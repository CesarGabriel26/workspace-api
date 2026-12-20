import { getRepository } from '@raymondfox/lite-orm';
import { Channel, Client, Message, Ticket } from '../../../entities';
import { env } from '../../../config/env';
import { channelDispatcher } from '../../../services/channels/channel-dispatcher.service';
import { socketEmitter } from '../../../services/realtime/socket-emitter.service';
import { httpError } from '../../../utils/http-error.util';
import { EditMessageDTO } from './editMessageUseCaseDTO';

export default class EditMessageUseCase {
  async execute(messageId: string, dto: EditMessageDTO) {
    const messageRepo = getRepository(Message);
    const message = await messageRepo.findById(messageId);
    if (!message) {
      throw httpError(404, 'Mensagem não encontrada.', 'MESSAGE_NOT_FOUND');
    }
    if (message.direction !== 'outbound') {
      throw httpError(403, 'Apenas mensagens enviadas pela equipe podem ser editadas.', 'CANNOT_EDIT_INBOUND');
    }
    if (message.deleted) {
      throw httpError(400, 'Não é possível editar uma mensagem apagada.', 'MESSAGE_DELETED');
    }

    const maxWindowMs = env.ticket.maxEditWindowMinutes * 60_000;
    if (Date.now() - new Date(message.timestamp).getTime() > maxWindowMs) {
      throw httpError(
        400,
        `Mensagens só podem ser editadas em até ${env.ticket.maxEditWindowMinutes} minutos após o envio.`,
        'EDIT_WINDOW_EXPIRED',
      );
    }

    if (message.visibility === 'public' && message.ticketId) {
      const [channel, ticket, client] = await Promise.all([
        getRepository(Channel).findById(message.channelId),
        getRepository(Ticket).findById(message.ticketId),
        getRepository(Client).findById(message.clientId),
      ]);
      if (channel && ticket && client) {
        await channelDispatcher.editMessage({
          channel,
          ticket,
          client,
          message,
          newBody: dto.body.trim(),
        });
      }
    }

    const now = new Date();
    const [updated] = await messageRepo.update(
      { id: message.id },
      { body: dto.body.trim(), edited: true, editedAt: now },
    );

    const result = updated || { ...message, body: dto.body.trim(), edited: true, editedAt: now };

    socketEmitter.emitToTickets('message:updated', {
      ticketId: result.ticketId,
      messageId: result.id,
      body: result.body,
      edited: true,
      editedAt: now.toISOString(),
    });

    return result;
  }
}
