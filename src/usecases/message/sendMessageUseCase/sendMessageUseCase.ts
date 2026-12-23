import { getPool, getRepository } from '@raymondfox/lite-orm';
import { Channel, Client, Message, Ticket, User } from '../../../entities';
import { env } from '../../../config/env';
import { uploadObject } from '../../../infra/storage';
import { channelDispatcher } from '../../../services/channels/channel-dispatcher.service';
import { socketEmitter } from '../../../services/realtime/socket-emitter.service';
import { workNotifications } from '../../../services/work-notifications.service';
import { httpError } from '../../../utils/http-error.util';
import { buildMediaStorageKey, inferMessageTypeFromMime, sanitizeFileName } from '../../../utils/media.util';
import { resolveMentionedUsers } from '../../../utils/mentions.util';
import { SendMessageDTO } from './sendMessageUseCaseDTO';

export interface MessageSenderActor {
  userId: string;
  username: string;
  user: User;
}

export default class SendMessageUseCase {
  async execute(dto: SendMessageDTO, actor: MessageSenderActor, file?: Express.Multer.File) {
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
    let replyToPreview: Partial<Message> | null = null;
    if (dto.replyToMessageId) {
      const replyRef = await messageRepo.findById(dto.replyToMessageId);
      if (replyRef) {
        replyToProviderMessageId = replyRef.providerMessageId || replyRef.waMessageId || null;
        replyToPreview = {
          id: replyRef.id,
          body: replyRef.body,
          type: replyRef.type,
          direction: replyRef.direction,
          deleted: replyRef.deleted,
          fileName: replyRef.fileName,
        };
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

    let dispatchError: string | null = null;

    if (visibility === 'public') {
      try {
        const dispatchResult = await channelDispatcher.sendMessage({
          channel,
          ticket,
          client,
          message: created,
          mediaBuffer: file?.buffer,
          ptt: dto.ptt,
          seconds: dto.seconds,
        });

        const patch: Partial<Message> = {};
        if (dispatchResult.providerMessageId) {
          patch.providerMessageId = dispatchResult.providerMessageId;
          if (channel.type === 'whatsapp') {
            patch.waMessageId = dispatchResult.providerMessageId;
          }
        }
        const resolvedStatus = dispatchResult.status || 'sent';
        patch.status = resolvedStatus;
        patch.delivered = resolvedStatus === 'delivered' || resolvedStatus === 'read';
        patch.read = resolvedStatus === 'read';

        const [updated] = await messageRepo.update({ id: created.id }, patch);
        if (updated) Object.assign(created, updated);
      } catch (err: any) {
        dispatchError = err?.message || 'Falha ao enviar mensagem para o canal.';
        const failedPatch: Partial<Message> = {
          status: 'failed',
          delivered: false,
          read: false,
          metadata: {
            ...(created.metadata || {}),
            dispatchError,
          },
        };
        const [updated] = await messageRepo.update({ id: created.id }, failedPatch);
        if (updated) {
          Object.assign(created, updated);
        } else {
          Object.assign(created, failedPatch);
        }
      }
    }

    if (replyToPreview && !created.replyToMessage) {
      created.replyToMessage = replyToPreview as Message;
    }
    if (!created.senderUser) {
      created.senderUser = { id: actor.userId, username: actor.username } as User;
    }

    // Atualiza updated_at do ticket para subir na fila
    await getPool().query(`UPDATE tickets SET updated_at = NOW() WHERE id = $1`, [ticket.id]);

    socketEmitter.emitToTickets('message:received', {
      ticketId: ticket.id,
      channelId: channel.id,
      message: created,
    });

    // Notifica colegas mencionados com @ em Notas Internas do atendimento
    if (visibility === 'internal' && finalBody.includes('@')) {
      const activeUsers = await getRepository(User).find({ filters: { isActive: true } });
      const { userIds: mentionedIds } = resolveMentionedUsers(
        finalBody,
        undefined,
        activeUsers,
        actor.userId,
      );
      if (mentionedIds.length > 0) {
        const snippet = finalBody.length > 140 ? `${finalBody.slice(0, 140)}…` : finalBody;
        await workNotifications
          .recordActivityAndNotify({
            entityType: 'ticket',
            entityId: ticket.id,
            actionType: 'mentioned',
            actorId: actor.userId,
            actorName: actor.username,
            message: `Mencionou você na nota interna: "${snippet}"`,
            cardCode: `#${ticket.code}`,
            cardTitle: client.name || ticket.phoneNumber || `Atendimento #${ticket.code}`,
            boardLabel: 'Atendimento',
            listLabel: 'Nota interna',
            startedAt: ticket.openedAt || ticket.createdAt,
            extraRecipientIds: mentionedIds,
          })
          .catch(() => undefined);
      }
    }

    return {
      message: created,
      duplicate: false,
      dispatchFailed: Boolean(dispatchError),
      dispatchError,
    };
  }
}
