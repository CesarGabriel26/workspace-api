import { getPool, getRepository } from '@raymondfox/lite-orm';
import { InternalChat } from '../../../entities';
import { socketEmitter } from '../../../services/realtime/socket-emitter.service';
import { InternalChatActor, queryHydratedInternalChats } from '../internalChat.helpers';
import { CreateInternalGroupDTO } from './createInternalGroupUseCaseDTO';

export default class CreateInternalGroupUseCase {
  async execute(actor: InternalChatActor, dto: CreateInternalGroupDTO) {
    const pool = getPool();
    const participantIds = Array.from(new Set([actor.userId, ...(dto.participantIds || [])]));

    const created = await getRepository(InternalChat).insert({
      isGroup: true,
      name: dto.name.trim(),
      icon: dto.icon?.trim() || null,
      groupKind: 'custom',
      department: null,
      createdById: actor.userId,
    });

    for (const uid of participantIds) {
      await pool.query(
        `INSERT INTO internal_chat_participants (chat_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [created.id, uid],
      );
    }

    const [hydrated] = await queryHydratedInternalChats(actor.userId, created.id);
    for (const uid of participantIds) {
      socketEmitter.emitToUser(uid, 'internal:chat-created', { chat: hydrated });
    }

    return hydrated;
  }
}
