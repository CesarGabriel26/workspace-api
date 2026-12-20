import { getRepository } from '@raymondfox/lite-orm';
import { InternalMessage } from '../../../entities';
import { socketEmitter } from '../../../services/realtime/socket-emitter.service';
import { httpError } from '../../../utils/http-error.util';
import {
  assertInternalChatAccess,
  getInternalChatRecipientUserIds,
  InternalChatActor,
} from '../internalChat.helpers';

export default class DeleteInternalMessageUseCase {
  async execute(actor: InternalChatActor, messageId: string) {
    const msgRepo = getRepository(InternalMessage);
    const msg = await msgRepo.findById(messageId);
    if (!msg) throw httpError(404, 'Mensagem não encontrada.', 'MESSAGE_NOT_FOUND');
    if (msg.senderId !== actor.userId) {
      throw httpError(403, 'Você só pode apagar suas próprias mensagens.', 'FORBIDDEN');
    }

    const chat = await assertInternalChatAccess(actor, msg.chatId);
    await msgRepo.update({ id: messageId }, { deleted: true });

    const recipientIds = await getInternalChatRecipientUserIds(chat);
    socketEmitter.emitToUsers(recipientIds, 'internal:message-deleted', {
      chatId: msg.chatId,
      messageId,
      deleted: true,
      deletedAt: new Date().toISOString(),
    });

    return { id: messageId, deleted: true };
  }
}
