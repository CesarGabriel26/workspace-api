import { getRepository } from '@raymondfox/lite-orm';
import { InternalMessage } from '../../../entities';
import { socketEmitter } from '../../../services/realtime/socket-emitter.service';
import { httpError } from '../../../utils/http-error.util';
import {
  assertInternalChatAccess,
  getInternalChatRecipientUserIds,
  InternalChatActor,
} from '../internalChat.helpers';
import { EditInternalMessageDTO } from './editInternalMessageUseCaseDTO';

export default class EditInternalMessageUseCase {
  async execute(actor: InternalChatActor, messageId: string, dto: EditInternalMessageDTO) {
    const msgRepo = getRepository(InternalMessage);
    const msg = await msgRepo.findById(messageId);
    if (!msg) throw httpError(404, 'Mensagem não encontrada.', 'MESSAGE_NOT_FOUND');
    if (msg.senderId !== actor.userId) {
      throw httpError(403, 'Você só pode editar suas próprias mensagens.', 'FORBIDDEN');
    }
    if (msg.deleted) {
      throw httpError(400, 'Não é possível editar uma mensagem apagada.', 'MESSAGE_DELETED');
    }

    const chat = await assertInternalChatAccess(actor, msg.chatId);
    const [updated] = await msgRepo.update({ id: messageId }, { body: dto.body.trim(), edited: true });
    const result = updated || { ...msg, body: dto.body.trim(), edited: true };

    const recipientIds = await getInternalChatRecipientUserIds(chat);
    socketEmitter.emitToUsers(recipientIds, 'internal:message-updated', {
      chatId: msg.chatId,
      messageId,
      body: result.body,
      edited: true,
      editedAt: new Date().toISOString(),
    });

    return result;
  }
}
