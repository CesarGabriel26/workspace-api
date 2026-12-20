import { getRepository } from '@raymondfox/lite-orm';
import { Channel, Client, Message, Ticket } from '../../../entities';
import { channelDispatcher } from '../../../services/channels/channel-dispatcher.service';
import { socketEmitter } from '../../../services/realtime/socket-emitter.service';
import { httpError } from '../../../utils/http-error.util';

export default class DeleteMessageUseCase {
  async execute(messageId: string) {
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
}
