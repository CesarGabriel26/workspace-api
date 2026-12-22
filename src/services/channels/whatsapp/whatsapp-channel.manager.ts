import { getRepository } from '@raymondfox/lite-orm';
import NodeCache from '@cacheable/node-cache';
import makeWASocket, {
  AnyMessageContent,
  Browsers,
  BufferJSON,
  CacheStore,
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  fetchLatestWaWebVersion,
  isJidBroadcast,
  isJidGroup,
  isJidNewsletter,
  isJidStatusBroadcast,
  isLidUser,
  jidNormalizedUser,
  makeCacheableSignalKeyStore,
  MiscMessageGenerationOptions,
  proto,
  WAMessage,
  WAMessageKey,
  WASocket,
} from 'baileys';
import pino from 'pino';
import { Channel, RawMessage } from '../../../entities';
import { env } from '../../../config/env';
import logger from '../../../logger';
import { socketEmitter } from '../../realtime/socket-emitter.service';
import {
  ChannelAdapter,
  OutboundDeletePayload,
  OutboundEditPayload,
  OutboundSendPayload,
  OutboundSendResult,
} from '../channel-adapter.interface';
import { inboundMessagePipeline } from '../inbound-message.pipeline';
import { usePostgresAuthState } from './pg-auth-state';
import {
  decryptSecretEncryptedEdit,
  extractTextFromContent,
  parseWhatsAppMessage,
  transcodeToOpusOgg,
} from './whatsapp-message-parser';

const log = logger.scope('WhatsAppManager');
const baileysLogger: any = pino({ level: env.whatsapp.logLevel });

export type WhatsAppConnectionStatus =
  | 'disconnected'
  | 'initializing'
  | 'qr'
  | 'authenticated'
  | 'connected'
  | 'auth_failure';

export interface WhatsAppSessionSnapshot {
  channelId: string;
  status: WhatsAppConnectionStatus;
  qr: string | null;
  phoneNumber: string | null;
  pushname: string | null;
  updatedAt: string;
}

class TtlSet {
  private readonly items = new Map<string, number>();
  constructor(private readonly ttlMs: number, private readonly maxSize = 2000) {}

  add(key: string) {
    this.prune();
    this.items.set(key, Date.now() + this.ttlMs);
  }

  has(key: string): boolean {
    const exp = this.items.get(key);
    if (!exp) return false;
    if (exp <= Date.now()) {
      this.items.delete(key);
      return false;
    }
    return true;
  }

  private prune() {
    const now = Date.now();
    for (const [k, exp] of this.items) {
      if (exp <= now) this.items.delete(k);
    }
    while (this.items.size > this.maxSize) {
      const oldest = this.items.keys().next().value;
      if (oldest === undefined) break;
      this.items.delete(oldest);
    }
  }
}

interface ChannelInstance {
  channelId: string;
  sock: WASocket | null;
  initializing: Promise<void> | null;
  shouldMaintain: boolean;
  reconnectTimer: NodeJS.Timeout | null;
  reconnectAttempts: number;
  clearAuth: (() => Promise<void>) | null;
  msgRetryCache: CacheStore;
  state: WhatsAppSessionSnapshot;
  sentByApi: TtlSet;
  editedByApi: TtlSet;
  revokedByApi: TtlSet;
}

function toWaJid(identifier: string): string {
  const trimmed = identifier.trim();
  if (trimmed.endsWith('@s.whatsapp.net') || trimmed.endsWith('@lid')) return trimmed;
  if (trimmed.endsWith('@c.us')) return trimmed.replace(/@c\.us$/i, '@s.whatsapp.net');
  const digits = trimmed.replace(/\D/g, '');
  return `${digits}@s.whatsapp.net`;
}

function toCanonicalPhone(jid: string): string | null {
  const normalized = jidNormalizedUser(jid);
  const digits = normalized.split('@')[0]?.replace(/\D/g, '') || '';
  if (digits.length >= 10 && digits.length <= 15) {
    return `${digits}@c.us`;
  }
  return null;
}

function shouldIgnoreJid(jid?: string | null): boolean {
  if (!jid) return true;
  return Boolean(
    isJidGroup(jid) ||
      isJidBroadcast(jid) ||
      isJidStatusBroadcast(jid) ||
      isJidNewsletter(jid),
  );
}

class WhatsAppChannelManager implements ChannelAdapter {
  public readonly type = 'whatsapp' as const;
  private readonly instances = new Map<string, ChannelInstance>();
  private cachedVersion: [number, number, number] | undefined;
  private watchdogTimer: NodeJS.Timeout | null = null;

  private getOrCreateInstance(channelId: string): ChannelInstance {
    let instance = this.instances.get(channelId);
    if (!instance) {
      instance = {
        channelId,
        sock: null,
        initializing: null,
        shouldMaintain: false,
        reconnectTimer: null,
        reconnectAttempts: 0,
        clearAuth: null,
        msgRetryCache: new NodeCache() as unknown as CacheStore,
        state: {
          channelId,
          status: 'disconnected',
          qr: null,
          phoneNumber: null,
          pushname: null,
          updatedAt: new Date().toISOString(),
        },
        sentByApi: new TtlSet(60_000),
        editedByApi: new TtlSet(60_000),
        revokedByApi: new TtlSet(60_000),
      };
      this.instances.set(channelId, instance);
    }
    return instance;
  }

  private setState(instance: ChannelInstance, patch: Partial<WhatsAppSessionSnapshot>) {
    instance.state = {
      ...instance.state,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    socketEmitter.emitToTickets('channel:status-changed', instance.state);
  }

  getStatus(channelId: string): WhatsAppSessionSnapshot {
    return this.getOrCreateInstance(channelId).state;
  }

  getAllStatuses(): WhatsAppSessionSnapshot[] {
    return Array.from(this.instances.values()).map((inst) => inst.state);
  }

  startWatchdog(): void {
    if (this.watchdogTimer) return;
    this.watchdogTimer = setInterval(() => {
      const now = Date.now();
      for (const instance of this.instances.values()) {
        if (!instance.shouldMaintain) continue;
        const updatedMs = new Date(instance.state.updatedAt).getTime();

        if (instance.state.status === 'initializing' && now - updatedMs > 90_000) {
          log.warn(`Watchdog: canal ${instance.channelId} travado em initializing. Reconectando...`);
          this.scheduleReconnect(instance, 2_000);
        } else if (
          instance.state.status === 'disconnected' &&
          !instance.reconnectTimer &&
          !instance.initializing
        ) {
          this.scheduleReconnect(instance, 3_000);
        }
      }
    }, 30_000);
    this.watchdogTimer.unref();
  }

  async startAutoConnectChannels(): Promise<void> {
    this.startWatchdog();
    if (!env.whatsapp.autoConnectOnStartup) return;

    const channels = await getRepository(Channel).find({
      filters: { type: 'whatsapp', isActive: true },
    });

    for (const channel of channels) {
      if (channel.settings?.autoConnect === false) continue;
      this.connect(channel.id).catch((err) =>
        log.warn(`Falha no auto-connect do canal WhatsApp ${channel.key}: ${err?.message}`),
      );
    }
  }

  async connect(channelId: string): Promise<WhatsAppSessionSnapshot> {
    const channel = await getRepository(Channel).findById(channelId);
    if (!channel || channel.type !== 'whatsapp') {
      throw Object.assign(new Error('Canal WhatsApp não encontrado.'), {
        status: 404,
        code: 'WHATSAPP_CHANNEL_NOT_FOUND',
      });
    }

    const instance = this.getOrCreateInstance(channelId);
    instance.shouldMaintain = true;

    if (instance.state.status === 'connected' && instance.sock) {
      return instance.state;
    }

    if (instance.initializing) {
      await instance.initializing;
      return instance.state;
    }

    if (instance.reconnectTimer) {
      clearTimeout(instance.reconnectTimer);
      instance.reconnectTimer = null;
    }

    instance.initializing = this.initializeSocket(instance).finally(() => {
      instance.initializing = null;
    });

    await instance.initializing;
    return instance.state;
  }

  async disconnect(channelId: string): Promise<WhatsAppSessionSnapshot> {
    const instance = this.getOrCreateInstance(channelId);
    instance.shouldMaintain = false;
    if (instance.reconnectTimer) {
      clearTimeout(instance.reconnectTimer);
      instance.reconnectTimer = null;
    }
    if (instance.sock) {
      try {
        instance.sock.end(new Error('Manual disconnect'));
      } catch {
        // Ignora erro ao encerrar socket
      }
      instance.sock = null;
    }
    this.setState(instance, { status: 'disconnected', qr: null });
    return instance.state;
  }

  async logout(channelId: string): Promise<WhatsAppSessionSnapshot> {
    const instance = this.getOrCreateInstance(channelId);
    instance.shouldMaintain = false;
    if (instance.reconnectTimer) {
      clearTimeout(instance.reconnectTimer);
      instance.reconnectTimer = null;
    }

    if (instance.sock) {
      try {
        await instance.sock.logout();
      } catch {
        try {
          instance.sock.end(new Error('Manual logout'));
        } catch {
          // ignore
        }
      }
      instance.sock = null;
    }

    const { clearAll } = await usePostgresAuthState(channelId);
    await clearAll();

    this.setState(instance, {
      status: 'disconnected',
      qr: null,
      phoneNumber: null,
      pushname: null,
    });

    return instance.state;
  }

  async shutdownAll(): Promise<void> {
    if (this.watchdogTimer) {
      clearInterval(this.watchdogTimer);
      this.watchdogTimer = null;
    }
    for (const instance of this.instances.values()) {
      instance.shouldMaintain = false;
      if (instance.reconnectTimer) clearTimeout(instance.reconnectTimer);
      try {
        instance.sock?.end(new Error('Server shutdown'));
      } catch {
        // ignore
      }
      instance.sock = null;
    }
  }

  private async resolveWaVersion(): Promise<[number, number, number]> {
    if (this.cachedVersion) return this.cachedVersion;
    try {
      const res = await fetchLatestWaWebVersion({});
      if (res.version) {
        this.cachedVersion = res.version;
        return res.version;
      }
    } catch {
      // fallback
    }
    const fallback = await fetchLatestBaileysVersion();
    this.cachedVersion = fallback.version;
    return fallback.version;
  }

  private scheduleReconnect(instance: ChannelInstance, explicitDelayMs?: number) {
    if (!instance.shouldMaintain) return;
    if (instance.reconnectTimer) clearTimeout(instance.reconnectTimer);

    instance.reconnectAttempts += 1;
    if (instance.reconnectAttempts >= 3) {
      this.cachedVersion = undefined;
    }

    const delay =
      explicitDelayMs ?? Math.min(30_000, 1_500 * Math.pow(2, Math.min(instance.reconnectAttempts - 1, 5)));

    instance.reconnectTimer = setTimeout(() => {
      instance.reconnectTimer = null;
      if (!instance.shouldMaintain) return;
      this.initializeSocket(instance).catch((err) => {
        log.warn(`Erro na reconexão do canal ${instance.channelId}: ${err?.message}`);
        this.scheduleReconnect(instance);
      });
    }, delay);
  }

  private async initializeSocket(instance: ChannelInstance): Promise<void> {
    this.setState(instance, { status: 'initializing', qr: null });

    const { state, saveCreds, clearAll } = await usePostgresAuthState(instance.channelId);
    instance.clearAuth = clearAll;

    const version = await this.resolveWaVersion();

    const sock = makeWASocket({
      version,
      logger: baileysLogger,
      auth: {
        creds: state.creds,
        keys: makeCacheableSignalKeyStore(state.keys, baileysLogger),
      },
      browser: Browsers.ubuntu('Chrome'),
      markOnlineOnConnect: false,
      syncFullHistory: false,
      keepAliveIntervalMs: 25_000,
      connectTimeoutMs: 60_000,
      msgRetryCounterCache: instance.msgRetryCache,
      shouldIgnoreJid,
      getMessage: async (key) => {
        if (!key.id) return undefined;
        const raw = await getRepository(RawMessage).findOne({
          filters: { channelId: instance.channelId, providerMessageId: key.id },
        });
        if (!raw?.rawPayload) return undefined;
        const parsed = JSON.parse(JSON.stringify(raw.rawPayload), BufferJSON.reviver) as WAMessage;
        return parsed.message || undefined;
      },
    });

    instance.sock = sock;

    sock.ev.on('creds.update', () => {
      saveCreds().catch((err) => log.warn(`Falha ao salvar creds (${instance.channelId}): ${err?.message}`));
    });

    sock.ev.on('connection.update', async (update) => {
      if (instance.sock !== sock) return;
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        this.setState(instance, { status: 'qr', qr });
      }

      if (connection === 'open') {
        instance.reconnectAttempts = 0;
        const userId = sock.user?.id ? jidNormalizedUser(sock.user.id) : null;
        const phoneNumber = userId ? userId.split('@')[0] : null;
        this.setState(instance, {
          status: 'connected',
          qr: null,
          phoneNumber,
          pushname: sock.user?.name || null,
        });
        log.success(`Canal WhatsApp ${instance.channelId} conectado (+${phoneNumber || 'desconhecido'})`);
      }

      if (connection === 'close') {
        const statusCode = (lastDisconnect?.error as any)?.output?.statusCode;
        const isLoggedOut =
          statusCode === DisconnectReason.loggedOut || statusCode === DisconnectReason.forbidden;

        instance.sock = null;

        if (isLoggedOut) {
          instance.shouldMaintain = false;
          await clearAll().catch(() => undefined);
          this.setState(instance, {
            status: 'auth_failure',
            qr: null,
            phoneNumber: null,
            pushname: null,
          });
          log.warn(`Canal WhatsApp ${instance.channelId} deslogado pelo dispositivo (code ${statusCode}).`);
          return;
        }

        this.setState(instance, { status: 'disconnected', qr: null });
        if (instance.shouldMaintain) {
          const delay =
            statusCode === DisconnectReason.restartRequired
              ? 1_000
              : statusCode === DisconnectReason.connectionReplaced
                ? 5_000
                : undefined;
          this.scheduleReconnect(instance, delay);
        }
      }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      const isBackfill = type !== 'notify';
      for (const msg of messages) {
        try {
          await this.handleUpsertMessage(instance, sock, msg, isBackfill);
        } catch (err: any) {
          log.warn(`Erro ao processar mensagem inbound (${instance.channelId}): ${err?.message}`);
        }
      }
    });

    sock.ev.on('messages.update', async (updates) => {
      for (const item of updates) {
        try {
          await this.handleMessageUpdate(instance, item);
        } catch (err: any) {
          log.warn(`Erro ao processar messages.update (${instance.channelId}): ${err?.message}`);
        }
      }
    });
  }

  private async resolvePhoneAndLid(
    sock: WASocket,
    key: WAMessageKey,
  ): Promise<{ phone: string | null; lid: string | null; conversationKey: string }> {
    const remoteJid = key.remoteJid || '';
    const altJid = (key as any).remoteJidAlt as string | undefined;

    let lid: string | null = isLidUser(remoteJid) ? jidNormalizedUser(remoteJid) : null;
    let phone: string | null = !lid ? toCanonicalPhone(remoteJid) : null;

    if (!phone && altJid && !isLidUser(altJid)) {
      phone = toCanonicalPhone(altJid);
    }
    if (!lid && altJid && isLidUser(altJid)) {
      lid = jidNormalizedUser(altJid);
    }

    if (!phone && lid) {
      try {
        const pn = await (sock.signalRepository as any)?.lidMapping?.getPNForLID?.(lid);
        if (pn) phone = toCanonicalPhone(pn);
      } catch {
        // Fallback: manterá lid como externalId
      }
    }

    return {
      phone,
      lid,
      conversationKey: phone || lid || remoteJid,
    };
  }

  private async handleUpsertMessage(
    instance: ChannelInstance,
    sock: WASocket,
    msg: WAMessage,
    isBackfill: boolean,
  ): Promise<void> {
    const remoteJid = msg.key.remoteJid;
    const keyId = msg.key.id;
    if (!remoteJid || !keyId || shouldIgnoreJid(remoteJid)) return;

    // Ignora eco das mensagens disparadas via API
    if (msg.key.fromMe && instance.sentByApi.has(keyId)) return;

    const parsed = parseWhatsAppMessage(msg);
    if (parsed.isIgnored) return;

    // Revogação recebida do WhatsApp
    if (parsed.isProtocolRevoke) {
      if (instance.revokedByApi.has(parsed.isProtocolRevoke.targetKeyId)) return;
      await inboundMessagePipeline.handleInboundDelete({
        channelId: instance.channelId,
        providerMessageId: parsed.isProtocolRevoke.targetKeyId,
      });
      return;
    }

    // Edição recebida do WhatsApp
    if (parsed.isProtocolEdit) {
      if (instance.editedByApi.has(parsed.isProtocolEdit.targetKeyId)) return;
      if (parsed.isProtocolEdit.newBody) {
        await inboundMessagePipeline.handleInboundEdit({
          channelId: instance.channelId,
          providerMessageId: parsed.isProtocolEdit.targetKeyId,
          newBody: parsed.isProtocolEdit.newBody,
        });
      }
      return;
    }

    // Suporte a edição criptografada (secretEncryptedMessage)
    const encEdit = (msg.message as any)?.secretEncryptedMessage;
    if (encEdit?.targetMessageKey?.id && encEdit.encPayload && encEdit.encIv) {
      const targetId = encEdit.targetMessageKey.id as string;
      const raw = await getRepository(RawMessage).findOne({
        filters: { channelId: instance.channelId, providerMessageId: targetId },
      });
      if (raw?.rawPayload) {
        const orig = JSON.parse(JSON.stringify(raw.rawPayload), BufferJSON.reviver) as WAMessage;
        const secret = orig.message?.messageContextInfo?.messageSecret;
        if (secret) {
          const decryptedText = await decryptSecretEncryptedEdit(
            encEdit.encPayload,
            encEdit.encIv,
            secret,
            targetId,
            remoteJid,
          );
          if (decryptedText) {
            await inboundMessagePipeline.handleInboundEdit({
              channelId: instance.channelId,
              providerMessageId: targetId,
              newBody: decryptedText,
            });
          }
        }
      }
      return;
    }

    const { phone, lid, conversationKey } = await this.resolvePhoneAndLid(sock, msg.key);
    if (!phone && !lid) return;

    let mediaBuffer: Buffer | undefined;
    if (parsed.hasMedia) {
      try {
        const downloaded = await downloadMediaMessage(
          msg,
          'buffer',
          {},
          { logger: baileysLogger, reuploadRequest: sock.updateMediaMessage },
        );
        if (Buffer.isBuffer(downloaded)) {
          mediaBuffer = downloaded;
        }
      } catch (err: any) {
        log.warn(`Falha ao baixar mídia inbound (${keyId}): ${err?.message}`);
      }
    }

    const rawSerialized = JSON.parse(JSON.stringify(msg, BufferJSON.replacer)) as Record<string, unknown>;
    const tsSeconds = Number(msg.messageTimestamp || Math.floor(Date.now() / 1000));

    await inboundMessagePipeline.process({
      channelId: instance.channelId,
      conversationKey,
      providerMessageId: keyId,
      direction: msg.key.fromMe ? 'outbound' : 'inbound',
      identityType: phone ? 'whatsapp_phone' : 'whatsapp_lid',
      externalId: phone || lid!,
      secondaryIdentity: phone && lid ? { identityType: 'whatsapp_lid', externalId: lid } : undefined,
      pushname: !msg.key.fromMe ? msg.pushName || undefined : undefined,
      phone,
      body: parsed.body,
      type: parsed.type,
      timestamp: new Date(tsSeconds * 1000),
      replyToProviderMessageId: parsed.replyToWaId ?? null,
      isForwarded: parsed.isForwarded,
      media: mediaBuffer
        ? {
            buffer: mediaBuffer,
            fileName: parsed.fileName,
            mimeType: parsed.mimeType,
            width: parsed.width,
            height: parsed.height,
          }
        : undefined,
      vcard: parsed.vcard,
      externalAdReply: parsed.externalAdReply,
      interactiveData: parsed.interactiveData,
      rawPayload: rawSerialized,
      isBackfill,
    });
  }

  private async handleMessageUpdate(instance: ChannelInstance, item: any): Promise<void> {
    const keyId = item.key?.id as string | undefined;
    if (!keyId) return;

    const editedMsg = item.update?.message?.editedMessage || item.update?.message?.protocolMessage?.editedMessage;
    if (editedMsg) {
      const newBody = extractTextFromContent(editedMsg);
      if (newBody && !instance.editedByApi.has(keyId)) {
        await inboundMessagePipeline.handleInboundEdit({
          channelId: instance.channelId,
          providerMessageId: keyId,
          newBody,
        });
      }
    }

    const status = item.update?.status as number | undefined;
    if (typeof status === 'number') {
      // Baileys WAMessageStatus: ERROR=0, PENDING=1, SERVER_ACK=2, DELIVERY_ACK=3, READ=4, PLAYED=5
      const mapped =
        status >= 4 ? 'read' : status === 3 ? 'delivered' : status === 2 ? 'sent' : null;
      if (mapped) {
        await inboundMessagePipeline.handleMessageStatusUpdate({
          channelId: instance.channelId,
          providerMessageId: keyId,
          status: mapped,
        });
      }
    }
  }

  async sendMessage(payload: OutboundSendPayload): Promise<OutboundSendResult> {
    const instance = this.getOrCreateInstance(payload.channel.id);
    if (!instance.sock || instance.state.status !== 'connected') {
      throw Object.assign(new Error('Canal WhatsApp não está conectado.'), {
        status: 503,
        code: 'WHATSAPP_NOT_CONNECTED',
      });
    }

    const fallbackContactId =
      payload.ticket.contactIdentifier &&
      (payload.ticket.contactIdentifier.includes('@') ||
        /^\d{10,15}$/.test(payload.ticket.contactIdentifier.replace(/\D/g, '')))
        ? payload.ticket.contactIdentifier
        : null;
    const targetRaw =
      payload.client.lid || payload.client.phone || payload.ticket.phoneNumber || fallbackContactId;
    if (!targetRaw) {
      throw Object.assign(new Error('Cliente não possui telefone ou LID vinculado para WhatsApp.'), {
        status: 400,
        code: 'MISSING_WHATSAPP_ADDRESS',
      });
    }

    const jid = toWaJid(targetRaw);
    const options: MiscMessageGenerationOptions = {};

    // Suporte a quote/reply buscando WAMessage original em raw_messages
    const replyProviderId = payload.message.replyToProviderMessageId || payload.message.replyToWaMessageId;
    if (replyProviderId) {
      const raw = await getRepository(RawMessage).findOne({
        filters: { channelId: payload.channel.id, providerMessageId: replyProviderId },
      });
      if (raw?.rawPayload) {
        options.quoted = JSON.parse(JSON.stringify(raw.rawPayload), BufferJSON.reviver) as WAMessage;
      }
    }

    let content: AnyMessageContent;
    if (payload.mediaBuffer) {
      const type = payload.message.type;
      const mime = payload.message.mimeType || 'application/octet-stream';
      const caption = payload.message.body || undefined;

      if (type === 'image') {
        content = { image: payload.mediaBuffer, mimetype: mime, caption };
      } else if (type === 'sticker') {
        content = { sticker: payload.mediaBuffer };
      } else if (type === 'video') {
        content = { video: payload.mediaBuffer, mimetype: mime, caption };
      } else if (type === 'ptt' || type === 'audio') {
        const isPtt = type === 'ptt' || Boolean(payload.ptt);
        const opus = isPtt ? await transcodeToOpusOgg(payload.mediaBuffer) : null;
        content = {
          audio: opus || payload.mediaBuffer,
          mimetype: opus ? 'audio/ogg; codecs=opus' : mime,
          ptt: isPtt && Boolean(opus),
          seconds: payload.seconds,
        };
      } else {
        content = {
          document: payload.mediaBuffer,
          mimetype: mime,
          fileName: payload.message.fileName || 'arquivo',
          caption,
        };
      }
    } else {
      content = { text: payload.message.body };
    }

    const sent = await instance.sock.sendMessage(jid, content, options);
    const providerMessageId = sent?.key?.id || null;

    if (providerMessageId) {
      instance.sentByApi.add(providerMessageId);
      const rawSerialized = JSON.parse(JSON.stringify(sent, BufferJSON.replacer)) as Record<string, unknown>;
      await getRepository(RawMessage)
        .upsert(
          {
            channelId: payload.channel.id,
            providerMessageId,
            conversationKey: payload.client.phone || jid,
            isOutbound: true,
            hasMedia: Boolean(payload.mediaBuffer),
            contentType: payload.message.type,
            rawPayload: rawSerialized,
            expiresAt: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
          },
          { conflictTarget: ['channelId', 'providerMessageId'] },
        )
        .catch(() => undefined);
    }

    return { providerMessageId, status: 'sent' };
  }

  async editMessage(payload: OutboundEditPayload): Promise<void> {
    const instance = this.getOrCreateInstance(payload.channel.id);
    const providerId = payload.message.providerMessageId || payload.message.waMessageId;
    if (!instance.sock || instance.state.status !== 'connected' || !providerId) return;

    const raw = await getRepository(RawMessage).findOne({
      filters: { channelId: payload.channel.id, providerMessageId: providerId },
    });
    const key: WAMessageKey = raw?.rawPayload
      ? (JSON.parse(JSON.stringify(raw.rawPayload), BufferJSON.reviver) as WAMessage).key
      : {
          remoteJid: toWaJid(payload.client.lid || payload.client.phone || payload.ticket.phoneNumber || ''),
          fromMe: true,
          id: providerId,
        };

    instance.editedByApi.add(providerId);
    await instance.sock.sendMessage(key.remoteJid!, { text: payload.newBody, edit: key });
  }

  async deleteMessage(payload: OutboundDeletePayload): Promise<void> {
    const instance = this.getOrCreateInstance(payload.channel.id);
    const providerId = payload.message.providerMessageId || payload.message.waMessageId;
    if (!instance.sock || instance.state.status !== 'connected' || !providerId) return;

    const raw = await getRepository(RawMessage).findOne({
      filters: { channelId: payload.channel.id, providerMessageId: providerId },
    });
    const key: WAMessageKey = raw?.rawPayload
      ? (JSON.parse(JSON.stringify(raw.rawPayload), BufferJSON.reviver) as WAMessage).key
      : {
          remoteJid: toWaJid(payload.client.lid || payload.client.phone || payload.ticket.phoneNumber || ''),
          fromMe: true,
          id: providerId,
        };

    instance.revokedByApi.add(providerId);
    await instance.sock.sendMessage(key.remoteJid!, { delete: key });
  }

  async downloadMedia(
    channelId: string,
    providerMessageId: string,
  ): Promise<{ buffer: Buffer; mimeType?: string } | null> {
    const instance = this.getOrCreateInstance(channelId);
    if (!instance.sock || instance.state.status !== 'connected') return null;

    const raw = await getRepository(RawMessage).findOne({
      filters: { channelId, providerMessageId },
    });
    if (!raw?.rawPayload) return null;

    const waMsg = JSON.parse(JSON.stringify(raw.rawPayload), BufferJSON.reviver) as WAMessage;
    const downloaded = await downloadMediaMessage(
      waMsg,
      'buffer',
      {},
      { logger: baileysLogger, reuploadRequest: instance.sock.updateMediaMessage },
    );

    if (!Buffer.isBuffer(downloaded)) return null;
    return { buffer: downloaded };
  }
}

export const whatsappChannelManager = new WhatsAppChannelManager();
