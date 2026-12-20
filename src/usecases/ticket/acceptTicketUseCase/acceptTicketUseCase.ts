import { getRepository } from '@raymondfox/lite-orm';
import { Department, Ticket } from '../../../entities';
import { socketEmitter } from '../../../services/realtime/socket-emitter.service';
import { httpError } from '../../../utils/http-error.util';
import { TicketActor } from '../ticket.helpers';
import { AcceptTicketDTO } from './acceptTicketUseCaseDTO';

export default class AcceptTicketUseCase {
  async execute(ticketId: string, dto: AcceptTicketDTO, actor: TicketActor) {
    const ticketRepo = getRepository(Ticket);
    const ticket = await ticketRepo.findById(ticketId);
    if (!ticket) throw httpError(404, 'Atendimento não encontrado.', 'TICKET_NOT_FOUND');

    if (ticket.status === 'Encerrado') {
      throw httpError(
        400,
        'Não é possível aceitar um atendimento já encerrado. Reabra-o primeiro.',
        'TICKET_CLOSED',
      );
    }

    let departmentId = ticket.departmentId ?? null;
    let departmentName = ticket.department;

    if (dto.departmentId) {
      const dept = await getRepository(Department).findById(dto.departmentId);
      if (!dept || !dept.isActive || !dept.isServiceable) {
        throw httpError(400, 'Departamento inválido ou indisponível.', 'INVALID_DEPARTMENT');
      }
      departmentId = dept.id;
      departmentName = dept.name;
    } else if (!departmentName || departmentName === 'Aguardando') {
      departmentId = actor.departmentId ?? null;
      departmentName = actor.department || 'Suporte';
    }

    const now = new Date();
    const [updated] = await ticketRepo.update(
      { id: ticket.id },
      {
        status: 'Atendendo',
        departmentId,
        department: departmentName,
        acceptedById: actor.userId,
        acceptedByName: actor.username,
        openedAt: now,
        unreadCount: 0,
        notifiedLevels: [],
        unassignedDepartmentNotifiedAt: null,
        waitingDepartmentNotifiedAt: null,
      },
    );

    const result = updated || ticket;
    socketEmitter.emitToTickets('ticket:accepted', {
      ticketId: result.id,
      ticket: result,
      acceptedById: actor.userId,
      acceptedByName: actor.username,
    });

    return result;
  }
}
