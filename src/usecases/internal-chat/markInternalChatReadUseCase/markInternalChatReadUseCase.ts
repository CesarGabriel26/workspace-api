import { getPool } from '@raymondfox/lite-orm';
import { socketEmitter } from '../../../services/realtime/socket-emitter.service';
import {
  assertInternalChatAccess,
  getInternalChatRecipientUserIds,
  InternalChatActor,
} from '../internalChat.helpers';

export default class MarkInternalChatReadUseCase {
  async execute(actor: InternalChatActor, chatId: string) {
    const chat = await assertInternalChatAccess(actor, chatId);
    const pool = getPool();

    await pool.query(
      `
      INSERT INTO internal_message_reads (message_id, user_id)
      SELECT m.id, $2
      FROM internal_messages m
      LEFT JOIN internal_message_reads r ON r.message_id = m.id AND r.user_id = $2
      WHERE m.chat_id = $1 AND r.user_id IS NULL
      ON CONFLICT DO NOTHING
      `,
      [chatId, actor.userId],
    );

    if (!chat.isGroup) {
      await pool.query(
        `UPDATE internal_messages SET read = TRUE WHERE chat_id = $1 AND receiver_id = $2 AND read = FALSE`,
        [chatId, actor.userId],
      );
    }

    const recipientIds = await getInternalChatRecipientUserIds(chat);
    for (const uid of recipientIds) {
      socketEmitter.emitToUser(uid, 'internal:messages-read', {
        chatId,
        userId: actor.userId,
      });
    }

    return { chatId, read: true };
  }
}
