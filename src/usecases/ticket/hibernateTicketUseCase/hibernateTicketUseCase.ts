import { getRepository } from '@raymondfox/lite-orm';
import { Ticket } from '../../../entities';
import { socketEmitter } from '../../../services/realtime/socket-emitter.service';
import { httpError } from '../../../utils/http-error.util';
import { HibernateTicketDTO } from './hibernateTicketUseCaseDTO';

export default class HibernateTicketUseCase {
  async execute(ticketId: string, dto: HibernateTicketDTO) {
    const ticketRepo = getRepository(Ticket);
    const ticket = await ticketRepo.findById(ticketId);
    if (!ticket) throw httpError(404, 'Atendimento não encontrado.', 'TICKET_NOT_FOUND');

    const [updated] = await ticketRepo.update({ id: ticket.id }, { isHibernated: dto.isHibernated });
    const result = updated || ticket;

    socketEmitter.emitToTickets('ticket:hibernated', {
      ticketId: result.id,
      isHibernated: result.isHibernated,
    });

    return result;
  }
}
