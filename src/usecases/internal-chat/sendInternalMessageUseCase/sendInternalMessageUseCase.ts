import { getPool, getRepository, Repository } from '@raymondfox/lite-orm';
import { InternalMessage } from '../../../entities';
import { env } from '../../../config/env';
import { uploadObject } from '../../../infra/storage';
import { socketEmitter } from '../../../services/realtime/socket-emitter.service';
import { httpError } from '../../../utils/http-error.util';
import { inferMessageTypeFromMime, sanitizeFileName } from '../../../utils/media.util';
import {
  assertInternalChatAccess,
  getInternalChatRecipientUserIds,
  HydratedInternalMessage,
  InternalChatActor,
} from '../internalChat.helpers';
import { SendInternalMessageDTO } from './sendInternalMessageUseCaseDTO';

export default class SendInternalMessageUseCase {
  repo = new Repository(InternalMessage);

  async execute(
    actor: InternalChatActor,
    chatId: string,
    dto: SendInternalMessageDTO,
    file?: Express.Multer.File,
  ): Promise<HydratedInternalMessage> {
    const chat = await assertInternalChatAccess(actor, chatId);
    const pool = getPool();

    const body = (dto.body || '').trim();
    if (!body && !file) {
      throw httpError(400, 'Informe o texto da mensagem ou anexe um arquivo.', 'EMPTY_MESSAGE');
    }

    let mediaStorageKey: string | null = null;
    let fileName: string | null = null;
    let messageType = dto.type || 'text';

    if (file) {
      fileName = sanitizeFileName(file.originalname);
      const mimeType = file.mimetype || 'application/octet-stream';
      messageType = dto.type || inferMessageTypeFromMime(mimeType, dto.ptt);
      mediaStorageKey = `internal-chat/${chatId}/${Date.now()}-${fileName}`;

      if (env.storage.enabled) {
        await uploadObject({
          key: mediaStorageKey,
          body: file.buffer,
          contentType: mimeType,
        });
      }
    }

    let receiverId: string | null = null;
    if (!chat.isGroup) {
      const partRes = await pool.query<{ user_id: string }>(
        `SELECT user_id FROM internal_chat_participants WHERE chat_id = $1 AND user_id <> $2 LIMIT 1`,
        [chatId, actor.userId],
      );
      receiverId = partRes.rows[0]?.user_id ?? null;
    }

    const msgRepo = getRepository(InternalMessage);
    const created = await msgRepo.insert({
      chatId,
      senderId: actor.userId,
      receiverId,
      body,
      type: messageType,
      direction: 'outbound',
      timestamp: new Date(),
      read: false,
      edited: false,
      deleted: false,
      replyToMessageId: dto.replyToMessageId || null,
      mediaStorageKey,
      fileLink: null,
      fileName,
      width: dto.width ?? null,
      height: dto.height ?? null,
    });

    if (file) {
      const fileLink = `/api/internal-chat/messages/${created.id}/media`;
      await msgRepo.update({ id: created.id }, { fileLink });
      created.fileLink = fileLink;
    }

    await Promise.all([
      pool.query(
        `INSERT INTO internal_message_reads (message_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [created.id, actor.userId],
      ),
      pool.query(`UPDATE internal_chats SET updated_at = NOW() WHERE id = $1`, [chatId]),
    ]);

    let replyToMessage: HydratedInternalMessage['replyToMessage'] = null;
    if (created.replyToMessageId) {
      const r = await msgRepo.findById(created.replyToMessageId);
      if (r) {
        replyToMessage = {
          id: r.id,
          body: r.body,
          type: r.type,
          senderId: r.senderId ?? null,
          deleted: r.deleted,
          fileName: r.fileName ?? null,
        };
      }
    }

    const hydrated: HydratedInternalMessage = {
      id: created.id,
      tempMessageId: dto.tempMessageId || null,
      chatId: created.chatId,
      senderId: created.senderId ?? null,
      receiverId: created.receiverId ?? null,
      body: created.body,
      type: created.type,
      direction: created.direction ?? null,
      timestamp: created.timestamp,
      read: created.read,
      edited: created.edited,
      deleted: created.deleted,
      replyToMessageId: created.replyToMessageId ?? null,
      mediaStorageKey: created.mediaStorageKey ?? null,
      fileLink: created.fileLink ?? null,
      fileName: created.fileName ?? null,
      width: created.width ?? null,
      height: created.height ?? null,
      createdAt: created.createdAt,
      sender: {
        id: actor.userId,
        username: actor.username,
        department: actor.department,
      },
      replyToMessage,
    };

    const recipientIds = await getInternalChatRecipientUserIds(chat);
    socketEmitter.emitToUsers(recipientIds, 'internal:message-received', {
      chatId,
      message: hydrated,
    });

    return hydrated;
  }
}
