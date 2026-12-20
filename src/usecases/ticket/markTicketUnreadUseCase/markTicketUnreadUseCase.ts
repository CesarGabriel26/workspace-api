import { getRepository } from '@raymondfox/lite-orm';
import { Ticket } from '../../../entities';
import { socketEmitter } from '../../../services/realtime/socket-emitter.service';
import { httpError } from '../../../utils/http-error.util';
import { MarkTicketUnreadDTO } from './markTicketUnreadUseCaseDTO';

export default class MarkTicketUnreadUseCase {
  async execute(ticketId: string, dto: MarkTicketUnreadDTO) {
    const ticketRepo = getRepository(Ticket);
    const ticket = await ticketRepo.findById(ticketId);
    if (!ticket) throw httpError(404, 'Atendimento não encontrado.', 'TICKET_NOT_FOUND');

    const count = Math.max(0, dto.unreadCount ?? 1);
    const [updated] = await ticketRepo.update({ id: ticket.id }, { unreadCount: count });
    const result = updated || ticket;

    socketEmitter.emitToTickets('ticket:unread', {
      ticketId: result.id,
      unreadCount: count,
    });

    return result;
  }
}
