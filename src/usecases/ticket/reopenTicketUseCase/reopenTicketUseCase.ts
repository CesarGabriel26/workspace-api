import { getRepository } from '@raymondfox/lite-orm';
import { Message, Ticket } from '../../../entities';
import { socketEmitter } from '../../../services/realtime/socket-emitter.service';
import { httpError } from '../../../utils/http-error.util';
import { ACTIVE_TICKET_STATUSES, TicketActor } from '../ticket.helpers';

export default class ReopenTicketUseCase {
  async execute(ticketId: string, actor: TicketActor) {
    const ticketRepo = getRepository(Ticket);
    const ticket = await ticketRepo.findById(ticketId);
    if (!ticket) throw httpError(404, 'Atendimento não encontrado.', 'TICKET_NOT_FOUND');

    if (ticket.status !== 'Encerrado') {
      throw httpError(400, 'Somente atendimentos encerrados podem ser reabertos.', 'TICKET_NOT_CLOSED');
    }

    const conflict = await ticketRepo.findOne({
      filters: {
        clientId: ticket.clientId,
        channelId: ticket.channelId,
        status: { $in: ACTIVE_TICKET_STATUSES },
      },
    });
    if (conflict) {
      throw httpError(
        409,
        'Já existe outro atendimento ativo para este cliente neste canal.',
        'ACTIVE_TICKET_EXISTS',
      );
    }

    const now = new Date();
    const [updated] = await ticketRepo.update(
      { id: ticket.id },
      {
        status: 'Atendendo',
        acceptedById: actor.userId,
        acceptedByName: actor.username,
        closedAt: null,
        closedById: null,
        closedByName: null,
        isHibernated: false,
        unreadCount: 0,
      },
    );

    const systemMessage = await getRepository(Message).insert({
      ticketId: ticket.id,
      channelId: ticket.channelId,
      clientId: ticket.clientId,
      senderUserId: actor.userId,
      body: `Atendimento reaberto por ${actor.username}.`,
      type: 'system',
      direction: 'system',
      visibility: 'public',
      timestamp: now,
      status: 'sent',
      delivered: true,
      read: true,
      metadata: { event: 'ticket-reopened' },
    });

    const result = updated || ticket;
    socketEmitter.emitToTickets('ticket:reopened', {
      ticketId: result.id,
      ticket: result,
      systemMessage,
    });

    return result;
  }
}
