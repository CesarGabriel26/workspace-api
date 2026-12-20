import { getRepository } from '@raymondfox/lite-orm';
import { Ticket } from '../../../entities';
import { socketEmitter } from '../../../services/realtime/socket-emitter.service';
import { httpError } from '../../../utils/http-error.util';

export default class MarkTicketReadUseCase {
  async execute(ticketId: string) {
    const ticketRepo = getRepository(Ticket);
    const ticket = await ticketRepo.findById(ticketId);
    if (!ticket) throw httpError(404, 'Atendimento não encontrado.', 'TICKET_NOT_FOUND');

    // Regra do legado: não zera unreadCount enquanto o ticket estiver em Aguardando
    if (ticket.status === 'Aguardando') {
      return ticket;
    }

    const [updated] = await ticketRepo.update({ id: ticket.id }, { unreadCount: 0 });
    const result = updated || ticket;

    socketEmitter.emitToTickets('ticket:read', {
      ticketId: result.id,
      unreadCount: 0,
    });

    return result;
  }
}
