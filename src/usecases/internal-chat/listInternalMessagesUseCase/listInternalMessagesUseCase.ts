import { getPool } from '@raymondfox/lite-orm';
import {
  assertInternalChatAccess,
  HydratedInternalMessage,
  InternalChatActor,
} from '../internalChat.helpers';
import { ListInternalMessagesDTO } from './listInternalMessagesUseCaseDTO';

export default class ListInternalMessagesUseCase {
  async execute(actor: InternalChatActor, dto: ListInternalMessagesDTO) {
    await assertInternalChatAccess(actor, dto.chatId);
    const pool = getPool();

    let beforeTs: Date | null = null;
    if (dto.before) {
      const ref = await pool.query<{ timestamp: Date }>(
        `SELECT timestamp FROM internal_messages WHERE id = $1 AND chat_id = $2`,
        [dto.before, dto.chatId],
      );
      beforeTs = ref.rows[0]?.timestamp ?? null;
    }

    const res = await pool.query(
      `
      SELECT
        m.id,
        m.chat_id AS "chatId",
        m.sender_id AS "senderId",
        m.receiver_id AS "receiverId",
        m.body,
        m.type,
        m.direction,
        m.timestamp,
        m.read,
        m.edited,
        m.deleted,
        m.reply_to_message_id AS "replyToMessageId",
        m.media_storage_key AS "mediaStorageKey",
        m.file_link AS "fileLink",
        m.file_name AS "fileName",
        m.width,
        m.height,
        m.created_at AS "createdAt",
        CASE WHEN u.id IS NOT NULL THEN jsonb_build_object(
          'id', u.id,
          'username', u.username,
          'department', u.department
        ) ELSE NULL END AS sender,
        CASE WHEN rm.id IS NOT NULL THEN jsonb_build_object(
          'id', rm.id,
          'body', rm.body,
          'type', rm.type,
          'senderId', rm.sender_id,
          'senderName', COALESCE(ru.username, 'Equipe'),
          'deleted', rm.deleted,
          'fileName', rm.file_name
        ) ELSE NULL END AS "replyToMessage"
      FROM internal_messages m
      LEFT JOIN users u ON u.id = m.sender_id
      LEFT JOIN internal_messages rm ON rm.id = m.reply_to_message_id
      LEFT JOIN users ru ON ru.id = rm.sender_id
      WHERE m.chat_id = $1
        ${beforeTs ? 'AND m.timestamp < $3' : ''}
      ORDER BY m.timestamp DESC, m.id DESC
      LIMIT $2
      `,
      beforeTs ? [dto.chatId, dto.limit + 1, beforeTs] : [dto.chatId, dto.limit + 1],
    );

    const hasMore = res.rows.length > dto.limit;
    const slice = (hasMore ? res.rows.slice(0, dto.limit) : res.rows).reverse();

    return {
      items: slice as HydratedInternalMessage[],
      pagination: {
        hasMore,
        oldestMessageId: slice[0]?.id ?? null,
      },
    };
  }
}
