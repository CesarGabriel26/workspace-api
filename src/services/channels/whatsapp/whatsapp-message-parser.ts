import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import { randomUUID } from 'crypto';
import {
  aesDecryptGCM,
  getContentType,
  hkdf,
  normalizeMessageContent,
  proto,
  WAMessage,
} from 'baileys';
import { ExternalAdReplyData, InteractiveData, VCardContact } from '../../../entities';

const ffmpegPath: string | null = (() => {
  if (process.env.FFMPEG_PATH && fs.existsSync(process.env.FFMPEG_PATH)) {
    return process.env.FFMPEG_PATH;
  }
  for (const sysPath of ['/usr/bin/ffmpeg', '/usr/local/bin/ffmpeg']) {
    if (fs.existsSync(sysPath)) return sysPath;
  }
  try {
    return require('ffmpeg-static') as string;
  } catch {
    return null;
  }
})();

export interface ParsedWhatsAppMessage {
  type: string;
  body: string;
  hasMedia: boolean;
  fileName?: string;
  mimeType?: string;
  width?: number | null;
  height?: number | null;
  replyToWaId?: string | null;
  isForwarded: boolean;
  vcard?: VCardContact | VCardContact[] | null;
  externalAdReply?: ExternalAdReplyData | null;
  interactiveData?: InteractiveData | null;
  isProtocolEdit?: { targetKeyId: string; newBody: string };
  isProtocolRevoke?: { targetKeyId: string };
  isIgnored?: boolean;
}

export function parseVCard(vcardStr: string): VCardContact {
  const fnMatch = vcardStr.match(/FN(?:;[^:]*)?:(.+)/i);
  const telMatch = vcardStr.match(/TEL(?:;[^:]*)?:([^\r\n]+)/i);
  return {
    name: (fnMatch?.[1] || 'Contato').trim(),
    phoneNumber: (telMatch?.[1] || '').trim(),
  };
}

export function extractExternalAdReply(contextInfo: any): ExternalAdReplyData | null {
  const ad = contextInfo?.externalAdReply;
  if (!ad) return null;
  return {
    title: ad.title || undefined,
    body: ad.body || undefined,
    mediaType: typeof ad.mediaType === 'number' ? ad.mediaType : undefined,
    thumbnailUrl: ad.thumbnailUrl || undefined,
    mediaUrl: ad.mediaUrl || undefined,
    sourceUrl: ad.sourceUrl || undefined,
    sourceId: ad.sourceId || undefined,
    sourceType: ad.sourceType || undefined,
  };
}

export function extractTextFromContent(content: proto.IMessage | null | undefined): string {
  const normalized = normalizeMessageContent(content);
  if (!normalized) return '';
  if (normalized.conversation) return normalized.conversation;
  if (normalized.extendedTextMessage?.text) return normalized.extendedTextMessage.text;
  if (normalized.imageMessage?.caption) return normalized.imageMessage.caption;
  if (normalized.videoMessage?.caption) return normalized.videoMessage.caption;
  if (normalized.documentMessage?.caption) return normalized.documentMessage.caption;
  if (normalized.buttonsResponseMessage?.selectedDisplayText) {
    return normalized.buttonsResponseMessage.selectedDisplayText;
  }
  if (normalized.listResponseMessage?.title) return normalized.listResponseMessage.title;
  if (normalized.templateButtonReplyMessage?.selectedDisplayText) {
    return normalized.templateButtonReplyMessage.selectedDisplayText;
  }
  return '';
}

export function parseWhatsAppMessage(msg: WAMessage): ParsedWhatsAppMessage {
  // Chamadas perdidas
  if (
    msg.messageStubType === proto.WebMessageInfo.StubType.CALL_MISSED_VOICE ||
    msg.messageStubType === proto.WebMessageInfo.StubType.CALL_MISSED_VIDEO
  ) {
    const isVideo = msg.messageStubType === proto.WebMessageInfo.StubType.CALL_MISSED_VIDEO;
    return {
      type: 'call_log',
      body: isVideo ? 'Chamada de vídeo perdida' : 'Chamada de voz perdida',
      hasMedia: false,
      isForwarded: false,
    };
  }

  const content = normalizeMessageContent(msg.message);
  if (!content) {
    return { type: 'unknown', body: '', hasMedia: false, isForwarded: false, isIgnored: true };
  }

  const contentType = getContentType(content);
  if (!contentType) {
    return { type: 'unknown', body: '', hasMedia: false, isForwarded: false, isIgnored: true };
  }

  // Ignora reações e atualizações de enquete (mesma regra do legado)
  if (contentType === 'reactionMessage' || contentType === 'pollUpdateMessage') {
    return { type: contentType, body: '', hasMedia: false, isForwarded: false, isIgnored: true };
  }

  // Protocol messages (Revoke / Edit)
  if (contentType === 'protocolMessage' && content.protocolMessage) {
    const pm = content.protocolMessage;
    if (pm.type === proto.Message.ProtocolMessage.Type.REVOKE && pm.key?.id) {
      return {
        type: 'protocol',
        body: '',
        hasMedia: false,
        isForwarded: false,
        isProtocolRevoke: { targetKeyId: pm.key.id },
      };
    }
    if (pm.type === proto.Message.ProtocolMessage.Type.MESSAGE_EDIT && pm.key?.id) {
      return {
        type: 'protocol',
        body: '',
        hasMedia: false,
        isForwarded: false,
        isProtocolEdit: {
          targetKeyId: pm.key.id,
          newBody: extractTextFromContent(pm.editedMessage),
        },
      };
    }
    return { type: 'protocol', body: '', hasMedia: false, isForwarded: false, isIgnored: true };
  }

  const inner: any = (content as any)[contentType];
  const contextInfo = inner?.contextInfo;
  const replyToWaId: string | null = contextInfo?.stanzaId || null;
  const isForwarded = Boolean(contextInfo?.isForwarded || (contextInfo?.forwardingScore ?? 0) > 0);
  const externalAdReply = extractExternalAdReply(contextInfo);

  switch (contentType) {
    case 'conversation':
      return {
        type: 'text',
        body: content.conversation || '',
        hasMedia: false,
        replyToWaId,
        isForwarded,
        externalAdReply,
      };
    case 'extendedTextMessage':
      return {
        type: 'text',
        body: content.extendedTextMessage?.text || '',
        hasMedia: false,
        replyToWaId,
        isForwarded,
        externalAdReply,
      };
    case 'imageMessage':
      return {
        type: 'image',
        body: content.imageMessage?.caption || '',
        hasMedia: true,
        mimeType: content.imageMessage?.mimetype || 'image/jpeg',
        fileName: `imagem-${Date.now()}.jpg`,
        width: content.imageMessage?.width ?? null,
        height: content.imageMessage?.height ?? null,
        replyToWaId,
        isForwarded,
        externalAdReply,
      };
    case 'videoMessage':
      return {
        type: 'video',
        body: content.videoMessage?.caption || '',
        hasMedia: true,
        mimeType: content.videoMessage?.mimetype || 'video/mp4',
        fileName: `video-${Date.now()}.mp4`,
        width: content.videoMessage?.width ?? null,
        height: content.videoMessage?.height ?? null,
        replyToWaId,
        isForwarded,
        externalAdReply,
      };
    case 'audioMessage': {
      const isPtt = Boolean(content.audioMessage?.ptt);
      return {
        type: isPtt ? 'ptt' : 'audio',
        body: '',
        hasMedia: true,
        mimeType: content.audioMessage?.mimetype || 'audio/ogg; codecs=opus',
        fileName: `audio-${Date.now()}.ogg`,
        replyToWaId,
        isForwarded,
      };
    }
    case 'documentMessage':
      return {
        type: 'document',
        body: content.documentMessage?.caption || '',
        hasMedia: true,
        mimeType: content.documentMessage?.mimetype || 'application/octet-stream',
        fileName: content.documentMessage?.fileName || `documento-${Date.now()}`,
        replyToWaId,
        isForwarded,
      };
    case 'stickerMessage':
      return {
        type: 'sticker',
        body: '',
        hasMedia: true,
        mimeType: content.stickerMessage?.mimetype || 'image/webp',
        fileName: `sticker-${Date.now()}.webp`,
        width: content.stickerMessage?.width ?? null,
        height: content.stickerMessage?.height ?? null,
        replyToWaId,
        isForwarded,
      };
    case 'contactMessage': {
      const contact = parseVCard(content.contactMessage?.vcard || '');
      return {
        type: 'vcard',
        body: contact.name || content.contactMessage?.displayName || 'Contato',
        hasMedia: false,
        vcard: contact,
        replyToWaId,
        isForwarded,
      };
    }
    case 'contactsArrayMessage': {
      const contacts = (content.contactsArrayMessage?.contacts || []).map((c) =>
        parseVCard(c.vcard || ''),
      );
      return {
        type: 'multi_vcard',
        body: `${contacts.length} contatos`,
        hasMedia: false,
        vcard: contacts,
        replyToWaId,
        isForwarded,
      };
    }
    case 'locationMessage':
    case 'liveLocationMessage': {
      const loc: any = inner;
      const lat = loc?.degreesLatitude;
      const lng = loc?.degreesLongitude;
      const label = loc?.name || loc?.address || '';
      return {
        type: 'location',
        body: label
          ? `${label} (https://maps.google.com/?q=${lat},${lng})`
          : `https://maps.google.com/?q=${lat},${lng}`,
        hasMedia: false,
        replyToWaId,
        isForwarded,
      };
    }
    case 'buttonsResponseMessage':
    case 'listResponseMessage':
    case 'templateButtonReplyMessage':
    case 'interactiveResponseMessage':
      return {
        type: 'text',
        body: extractTextFromContent(content) || '[Resposta interativa]',
        hasMedia: false,
        replyToWaId,
        isForwarded,
      };
    case 'interactiveMessage':
    case 'buttonsMessage':
    case 'listMessage':
    case 'templateMessage':
    case 'orderMessage': {
      const interactiveData: InteractiveData = {
        kind: contentType === 'orderMessage' ? 'order' : 'interactive',
        title: inner?.header?.title || inner?.title || undefined,
        body: inner?.body?.text || inner?.contentText || inner?.message || '',
        footer: inner?.footer?.text || inner?.footerText || undefined,
      };
      return {
        type: 'interactive',
        body: interactiveData.body || interactiveData.title || '[Mensagem interativa]',
        hasMedia: false,
        interactiveData,
        replyToWaId,
        isForwarded,
      };
    }
    default:
      return {
        type: 'unhandled',
        body: `[Mensagem ${contentType}]`,
        hasMedia: false,
        interactiveData: {
          kind: 'unhandled',
          title: contentType,
          body: JSON.stringify(inner || {}).slice(0, 1000),
        },
        replyToWaId,
        isForwarded,
      };
  }
}

export async function decryptSecretEncryptedEdit(
  encPayload: Uint8Array,
  encIv: Uint8Array,
  messageSecret: Uint8Array,
  targetMsgId: string,
  senderJid: string,
): Promise<string | null> {
  try {
    const sign = Buffer.concat([
      Buffer.from(targetMsgId),
      Buffer.from(senderJid),
      Buffer.from('Message Edit'),
    ]);
    const key = await hkdf(Buffer.from(messageSecret), 32, { info: sign.toString('binary') });
    const aad = Buffer.from(`${targetMsgId}\u0000${senderJid}`);
    const decrypted = aesDecryptGCM(Buffer.from(encPayload), key, Buffer.from(encIv), aad);
    const decoded = proto.Message.decode(decrypted);
    return extractTextFromContent(decoded);
  } catch {
    return null;
  }
}

export async function transcodeToOpusOgg(inputBuffer: Buffer): Promise<Buffer | null> {
  if (!ffmpegPath) return null;

  const tmpDir = os.tmpdir();
  const id = randomUUID();
  const inPath = path.join(tmpDir, `wa-in-${id}`);
  const outPath = path.join(tmpDir, `wa-out-${id}.ogg`);

  try {
    await fs.promises.writeFile(inPath, inputBuffer);
    await new Promise<void>((resolve, reject) => {
      const proc = spawn(ffmpegPath, [
        '-y',
        '-i',
        inPath,
        '-c:a',
        'libopus',
        '-b:a',
        '32k',
        '-ac',
        '1',
        '-ar',
        '48000',
        '-f',
        'ogg',
        outPath,
      ]);
      proc.on('error', reject);
      proc.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}`))));
    });
    return await fs.promises.readFile(outPath);
  } catch {
    return null;
  } finally {
    fs.promises.unlink(inPath).catch(() => undefined);
    fs.promises.unlink(outPath).catch(() => undefined);
  }
}
