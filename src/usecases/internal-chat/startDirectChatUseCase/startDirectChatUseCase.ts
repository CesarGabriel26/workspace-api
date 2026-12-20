import { getPool, getRepository } from '@raymondfox/lite-orm';
import { InternalChat } from '../../../entities';
import { socketEmitter } from '../../../services/realtime/socket-emitter.service';
import { httpError } from '../../../utils/http-error.util';
import { InternalChatActor, queryHydratedInternalChats } from '../internalChat.helpers';
import { StartDirectChatDTO } from './startDirectChatUseCaseDTO';

export default class StartDirectChatUseCase {
  async execute(actor: InternalChatActor, dto: StartDirectChatDTO) {
    if (dto.targetUserId === actor.userId) {
      throw httpError(400, 'Não é possível iniciar uma conversa direta consigo mesmo.', 'SELF_DM_NOT_ALLOWED');
    }

    const pool = getPool();
    const existing = await pool.query<{ id: string }>(
      `
      SELECT c.id
      FROM internal_chats c
      WHERE c.is_group = FALSE
        AND EXISTS (SELECT 1 FROM internal_chat_participants p WHERE p.chat_id = c.id AND p.user_id = $1)
        AND EXISTS (SELECT 1 FROM internal_chat_participants p WHERE p.chat_id = c.id AND p.user_id = $2)
        AND (SELECT COUNT(*) FROM internal_chat_participants p WHERE p.chat_id = c.id) = 2
      LIMIT 1
      `,
      [actor.userId, dto.targetUserId],
    );

    let chatId = existing.rows[0]?.id;
    let wasCreated = false;
    if (!chatId) {
      const created = await getRepository(InternalChat).insert({
        isGroup: false,
        name: null,
        icon: null,
        groupKind: null,
        department: null,
        createdById: actor.userId,
      });
      chatId = created.id;
      wasCreated = true;

      await pool.query(
        `
        INSERT INTO internal_chat_participants (chat_id, user_id)
        VALUES ($1, $2), ($1, $3)
        ON CONFLICT DO NOTHING
        `,
        [chatId, actor.userId, dto.targetUserId],
      );
    }

    const [hydrated] = await queryHydratedInternalChats(actor.userId, chatId);
    if (!hydrated) {
      throw httpError(404, 'Conversa não encontrada.', 'CHAT_NOT_FOUND');
    }

    if (wasCreated) {
      const [targetHydrated] = await queryHydratedInternalChats(dto.targetUserId, chatId);
      socketEmitter.emitToUser(actor.userId, 'internal:chat-created', { chat: hydrated });
      if (targetHydrated) {
        socketEmitter.emitToUser(dto.targetUserId, 'internal:chat-created', { chat: targetHydrated });
      }
    }

    return hydrated;
  }
}
