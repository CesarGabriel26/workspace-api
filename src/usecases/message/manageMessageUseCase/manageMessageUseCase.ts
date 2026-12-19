import { getPool, getRepository } from '@raymondfox/lite-orm';
import { Channel, Client, Message, Ticket, User } from '../../../entities';
import { env } from '../../../config/env';
import { getObjectData, getObjectPresignedUrl, uploadObject } from '../../../infra/storage';
import { channelDispatcher } from '../../../services/channels/channel-dispatcher.service';
import { socketEmitter } from '../../../services/realtime/socket-emitter.service';
import { httpError } from '../../../utils/http-error.util';
import { buildMediaStorageKey, inferMessageTypeFromMime, sanitizeFileName } from '../../../utils/media.util';
import { EditMessageDTO, SearchMessagesDTO, SendMessageDTO } from './manageMessageUseCaseDTO';

export interface MessageSenderActor {
  userId: string;
  username: string;
  user: User;
}

export default class ManageMessageUseCase {
  async send(dto: SendMessageDTO, actor: MessageSenderActor, file?: Express.Multer.File) {
    const ticketRepo = getRepository(Ticket);
    const messageRepo = getRepository(Message);

    const ticket = await ticketRepo.findById(dto.ticketId);
    if (!ticket) {
      throw httpError(404, 'Atendimento não encontrado.', 'TICKET_NOT_FOUND');
    }

    const visibility = dto.visibility === 'internal' ? 'internal' : 'public';

    if (visibility === 'public' && ticket.status !== 'Atendendo') {
      throw httpError(
        400,
        ticket.status === 'Aguardando'
          ? 'Aceite o atendimento antes de enviar mensagens ao cliente.'
          : 'Reabra o atendimento antes de enviar mensagens ao cliente.',
        'TICKET_NOT_ATTENDING',
      );
    }

    // Idempotência via tempMessageId (outbox offline do frontend)
    if (dto.tempMessageId) {
      const existing = await messageRepo.findOne({
        filters: { ticketId: ticket.id, tempMessageId: dto.tempMessageId },
      });
      if (existing) {
        return { message: existing, duplicate: true };
      }
    }

    const rawBody = (dto.body || '').trim();
    if (!rawBody && !file) {
      throw httpError(400, 'Informe o texto da mensagem ou anexe um arquivo.', 'EMPTY_MESSAGE');
    }

    const [channel, client] = await Promise.all([
      getRepository(Channel).findById(ticket.channelId),
      getRepository(Client).findById(ticket.clientId),
    ]);

    if (!channel || !channel.isActive) {
      throw httpError(400, 'Canal do atendimento indisponível ou inativo.', 'INVALID_CHANNEL');
    }
    if (!client) {
      throw httpError(404, 'Cliente do atendimento não encontrado.', 'CLIENT_NOT_FOUND');
    }

    let replyToProviderMessageId: string | null = null;
    if (dto.replyToMessageId) {
      const replyRef = await messageRepo.findById(dto.replyToMessageId);
      if (replyRef) {
        replyToProviderMessageId = replyRef.providerMessageId || replyRef.waMessageId || null;
      }
    }

    // Assinatura do atendente (apenas mensagens públicas quando habilitada)
    let finalBody = rawBody;
    if (visibility === 'public' && actor.user.signatureEnabled && !dto.skipSignature && rawBody) {
      const prefix = `*${actor.username}*:\n`;
      if (!finalBody.startsWith(prefix)) {
        finalBody = `${prefix}${finalBody}`;
      }
    }

    let mediaStorageKey: string | null = null;
    let fileName: string | null = null;
    let mimeType: string | null = null;
    let fileSize: number | null = null;
    let messageType = dto.type || 'text';

    if (file) {
      fileName = sanitizeFileName(file.originalname);
      mimeType = file.mimetype || 'application/octet-stream';
      fileSize = file.size;
      messageType = dto.type || inferMessageTypeFromMime(mimeType, dto.ptt);
      mediaStorageKey = buildMediaStorageKey({
        channelId: channel.id,
        ticketId: ticket.id,
        fileName,
      });

      if (env.storage.enabled) {
        await uploadObject({
          key: mediaStorageKey,
          body: file.buffer,
          contentType: mimeType,
        });
      }
    }

    // Auto-deshibernação ao enviar mensagem
    if (ticket.isHibernated) {
      await ticketRepo.update({ id: ticket.id }, { isHibernated: false });
      ticket.isHibernated = false;
      socketEmitter.emitToTickets('ticket:hibernated', {
        ticketId: ticket.id,
        isHibernated: false,
      });
    }

    const now = new Date();
    const created = await messageRepo.insert({
      ticketId: ticket.id,
      channelId: channel.id,
      clientId: client.id,
      senderUserId: actor.userId,
      tempMessageId: dto.tempMessageId || null,
      body: finalBody,
      type: messageType,
      direction: 'outbound',
      visibility,
      timestamp: now,
      status: visibility === 'internal' ? 'read' : 'sent',
      delivered: visibility === 'internal',
      read: visibility === 'internal',
      replyToMessageId: dto.replyToMessageId || null,
      replyToWaMessageId: channel.type === 'whatsapp' ? replyToProviderMessageId : null,
      replyToProviderMessageId,
      forwardedFromMessageId: dto.forwardedFromMessageId || null,
      isForwarded: Boolean(dto.forwardedFromMessageId),
      hasMedia: Boolean(file),
      mediaStorageKey,
      fileName,
      mimeType,
      fileSize,
      width: dto.width ?? null,
      height: dto.height ?? null,
      metadata: {
        senderUsername: actor.username,
        ...(dto.ptt ? { ptt: true, seconds: dto.seconds } : {}),
      },
    });

    if (file) {
      const fileLink = `/api/messages/${created.id}/media`;
      await messageRepo.update({ id: created.id }, { fileLink });
      created.fileLink = fileLink;
    }

    if (visibility === 'public') {
      const dispatchResult = await channelDispatcher.sendMessage({
        channel,
        ticket,
        client,
        message: created,
        mediaBuffer: file?.buffer,
        ptt: dto.ptt,
        seconds: dto.seconds,
      });

      if (dispatchResult.providerMessageId || dispatchResult.status) {
        const patch: Partial<Message> = {};
        if (dispatchResult.providerMessageId) {
          patch.providerMessageId = dispatchResult.providerMessageId;
          if (channel.type === 'whatsapp') {
            patch.waMessageId = dispatchResult.providerMessageId;
          }
        }
        if (dispatchResult.status) {
          patch.status = dispatchResult.status;
          patch.delivered = dispatchResult.status === 'delivered' || dispatchResult.status === 'read';
          patch.read = dispatchResult.status === 'read';
        }
        const [updated] = await messageRepo.update({ id: created.id }, patch);
        if (updated) Object.assign(created, updated);
      }
    }

    // Atualiza updated_at do ticket para subir na fila
    await ticketRepo.update({ id: ticket.id }, { updatedAt: new Date() });

    socketEmitter.emitToTickets('message:received', {
      ticketId: ticket.id,
      channelId: channel.id,
      message: created,
    });

    return { message: created, duplicate: false };
  }

  async edit(messageId: string, dto: EditMessageDTO) {
    const messageRepo = getRepository(Message);
    const message = await messageRepo.findById(messageId);
    if (!message) {
      throw httpError(404, 'Mensagem não encontrada.', 'MESSAGE_NOT_FOUND');
    }
    if (message.direction !== 'outbound') {
      throw httpError(403, 'Apenas mensagens enviadas pela equipe podem ser editadas.', 'CANNOT_EDIT_INBOUND');
    }
    if (message.deleted) {
      throw httpError(400, 'Não é possível editar uma mensagem apagada.', 'MESSAGE_DELETED');
    }

    const maxWindowMs = env.ticket.maxEditWindowMinutes * 60_000;
    if (Date.now() - new Date(message.timestamp).getTime() > maxWindowMs) {
      throw httpError(
        400,
        `Mensagens só podem ser editadas em até ${env.ticket.maxEditWindowMinutes} minutos após o envio.`,
        'EDIT_WINDOW_EXPIRED',
      );
    }

    if (message.visibility === 'public' && message.ticketId) {
      const [channel, ticket, client] = await Promise.all([
        getRepository(Channel).findById(message.channelId),
        getRepository(Ticket).findById(message.ticketId),
        getRepository(Client).findById(message.clientId),
      ]);
      if (channel && ticket && client) {
        await channelDispatcher.editMessage({
          channel,
          ticket,
          client,
          message,
          newBody: dto.body.trim(),
        });
      }
    }

    const now = new Date();
    const [updated] = await messageRepo.update(
      { id: message.id },
      { body: dto.body.trim(), edited: true, editedAt: now },
    );

    const result = updated || { ...message, body: dto.body.trim(), edited: true, editedAt: now };

    socketEmitter.emitToTickets('message:updated', {
      ticketId: result.ticketId,
      messageId: result.id,
      body: result.body,
      edited: true,
      editedAt: now.toISOString(),
    });

    return result;
  }

  async remove(messageId: string) {
    const messageRepo = getRepository(Message);
    const message = await messageRepo.findById(messageId);
    if (!message) {
      throw httpError(404, 'Mensagem não encontrada.', 'MESSAGE_NOT_FOUND');
    }
    if (message.direction !== 'outbound') {
      throw httpError(403, 'Apenas mensagens enviadas pela equipe podem ser apagadas.', 'CANNOT_DELETE_INBOUND');
    }
    if (message.deleted) {
      return message;
    }

    if (message.visibility === 'public' && message.ticketId) {
      const [channel, ticket, client] = await Promise.all([
        getRepository(Channel).findById(message.channelId),
        getRepository(Ticket).findById(message.ticketId),
        getRepository(Client).findById(message.clientId),
      ]);
      if (channel && ticket && client) {
        await channelDispatcher.deleteMessage({
          channel,
          ticket,
          client,
          message,
        });
      }
    }

    const now = new Date();
    const [updated] = await messageRepo.update(
      { id: message.id },
      { deleted: true, deletedAt: now },
    );

    const result = updated || { ...message, deleted: true, deletedAt: now };

    socketEmitter.emitToTickets('message:deleted', {
      ticketId: result.ticketId,
      messageId: result.id,
      deletedAt: now.toISOString(),
    });

    return result;
  }

  async search(dto: SearchMessagesDTO) {
    const db = getPool();
    const conditions: string[] = [
      `(m.search_vector @@ plainto_tsquery('portuguese', $1) OR m.body ILIKE $2 OR m.file_name ILIKE $2)`,
    ];
    const params: unknown[] = [dto.q, `%${dto.q}%`];

    if (dto.ticketId) {
      params.push(dto.ticketId);
      conditions.push(`m.ticket_id = $${params.length}`);
    }
    if (dto.clientId) {
      params.push(dto.clientId);
      conditions.push(`m.client_id = $${params.length}`);
    }
    if (dto.channelId) {
      params.push(dto.channelId);
      conditions.push(`m.channel_id = $${params.length}`);
    }
    if (dto.companyId) {
      params.push(dto.companyId);
      conditions.push(`t.company_id = $${params.length}`);
    }

    const whereSql = conditions.join(' AND ');
    const offset = (dto.page - 1) * dto.pageSize;

    const countResult = await db.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total
       FROM messages m
       LEFT JOIN tickets t ON t.id = m.ticket_id
       WHERE ${whereSql}`,
      params,
    );

    const totalItems = Number(countResult.rows[0]?.total || 0);
    const dataParams = [...params, dto.pageSize, offset];

    const dataResult = await db.query(
      `SELECT
          m.id, m.ticket_id AS "ticketId", m.channel_id AS "channelId",
          m.client_id AS "clientId", m.body, m.type, m.direction, m.visibility,
          m.timestamp, m.file_name AS "fileName", m.deleted,
          t.code AS "ticketCode", t.status AS "ticketStatus", t.department AS "ticketDepartment",
          c.name AS "clientName", c.phone AS "clientPhone", c.email AS "clientEmail"
       FROM messages m
       LEFT JOIN tickets t ON t.id = m.ticket_id
       LEFT JOIN clients c ON c.id = m.client_id
       WHERE ${whereSql}
       ORDER BY m.timestamp DESC
       LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
      dataParams,
    );

    return {
      items: dataResult.rows,
      pagination: {
        pageIndex: dto.page,
        pageSize: dto.pageSize,
        totalItems,
        totalPages: Math.ceil(totalItems / dto.pageSize),
      },
    };
  }

  async resolveMedia(messageId: string, rangeHeader?: string, presignedOnly = false) {
    const messageRepo = getRepository(Message);
    const message = await messageRepo.findById(messageId);
    if (!message || !message.hasMedia) {
      throw httpError(404, 'Mídia da mensagem não encontrada.', 'MEDIA_NOT_FOUND');
    }

    let storageKey = message.mediaStorageKey || null;

    // Backfill sob demanda via adaptador do canal (ex: mídia legada do WhatsApp ainda não salva no S3)
    if (!storageKey && (message.providerMessageId || message.waMessageId)) {
      const channel = await getRepository(Channel).findById(message.channelId);
      if (channel) {
        const downloaded = await channelDispatcher.downloadMedia(
          channel.type,
          channel.id,
          (message.providerMessageId || message.waMessageId)!,
        );
        if (downloaded && env.storage.enabled) {
          storageKey = buildMediaStorageKey({
            channelId: channel.id,
            ticketId: message.ticketId,
            fileName: message.fileName || `media-${message.id}`,
          });
          await uploadObject({
            key: storageKey,
            body: downloaded.buffer,
            contentType: downloaded.mimeType || message.mimeType || 'application/octet-stream',
          });
          await messageRepo.update({ id: message.id }, { mediaStorageKey: storageKey });
        }
      }
    }

    if (!storageKey) {
      throw httpError(404, 'Arquivo de mídia indisponível no armazenamento.', 'STORAGE_OBJECT_NOT_FOUND');
    }

    if (presignedOnly) {
      const url = await getObjectPresignedUrl(storageKey, 3600);
      return { mode: 'presigned' as const, url };
    }

    const s3Object = await getObjectData(storageKey, rangeHeader);
    return {
      mode: 'stream' as const,
      message,
      s3Object,
    };
  }
}
