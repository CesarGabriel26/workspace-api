import { getPool, getRepository } from '@raymondfox/lite-orm';
import { InternalChat } from '../../../entities';
import { socketEmitter } from '../../../services/realtime/socket-emitter.service';
import { httpError } from '../../../utils/http-error.util';
import {
  assertInternalChatAccess,
  getInternalChatRecipientUserIds,
  InternalChatActor,
  queryHydratedInternalChats,
} from '../internalChat.helpers';
import { UpdateInternalGroupDTO } from './updateInternalGroupUseCaseDTO';

export default class UpdateInternalGroupUseCase {
  async execute(actor: InternalChatActor, chatId: string, dto: UpdateInternalGroupDTO) {
    const pool = getPool();
    const chat = await assertInternalChatAccess(actor, chatId);
    if (!chat.isGroup || chat.groupKind === 'sector') {
      throw httpError(400, 'Apenas grupos customizados podem ser editados.', 'INVALID_GROUP_EDIT');
    }

    const patch: Partial<InternalChat> = {};
    if (dto.name !== undefined) patch.name = dto.name.trim();
    if (dto.icon !== undefined) patch.icon = dto.icon?.trim() || null;

    if (Object.keys(patch).length > 0) {
      await getRepository(InternalChat).update({ id: chatId }, patch);
    }

    if (dto.addParticipantIds?.length) {
      for (const uid of dto.addParticipantIds) {
        await pool.query(
          `INSERT INTO internal_chat_participants (chat_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [chatId, uid],
        );
      }
    }

    if (dto.removeParticipantId) {
      await pool.query(
        `DELETE FROM internal_chat_participants WHERE chat_id = $1 AND user_id = $2`,
        [chatId, dto.removeParticipantId],
      );
    }

    const [hydrated] = await queryHydratedInternalChats(actor.userId, chatId);
    const recipientIds = await getInternalChatRecipientUserIds(chat);
    socketEmitter.emitToUsers(recipientIds, 'internal:chat-updated', { chat: hydrated });

    if (dto.removeParticipantId) {
      socketEmitter.emitToUser(dto.removeParticipantId, 'internal:chat-removed', { chatId });
    }

    return hydrated;
  }
}
