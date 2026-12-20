import { getRepository } from '@raymondfox/lite-orm';
import { Department, Message, Ticket, User } from '../../../entities';
import { socketEmitter } from '../../../services/realtime/socket-emitter.service';
import { httpError } from '../../../utils/http-error.util';
import { TicketActor } from '../ticket.helpers';
import { TransferTicketDTO } from './transferTicketUseCaseDTO';

export default class TransferTicketUseCase {
  async execute(ticketId: string, dto: TransferTicketDTO, actor: TicketActor) {
    const ticketRepo = getRepository(Ticket);
    const ticket = await ticketRepo.findById(ticketId);
    if (!ticket) throw httpError(404, 'Atendimento não encontrado.', 'TICKET_NOT_FOUND');
    if (ticket.status === 'Encerrado') {
      throw httpError(400, 'Não é possível transferir um atendimento encerrado.', 'TICKET_CLOSED');
    }

    let targetDepartmentId = ticket.departmentId ?? null;
    let targetDepartmentName = ticket.department;
    let targetUserId: string | null = null;
    let targetUserName: string | null = null;

    if (dto.targetUserId) {
      const targetUser = await getRepository(User).findById(dto.targetUserId);
      if (!targetUser || !targetUser.isActive) {
        throw httpError(400, 'Usuário de destino inválido ou inativo.', 'INVALID_TARGET_USER');
      }
      targetUserId = targetUser.id;
      targetUserName = targetUser.username;
      targetDepartmentId = targetUser.departmentId ?? targetDepartmentId;
      targetDepartmentName = targetUser.department || targetDepartmentName;
    }

    if (dto.departmentId) {
      const dept = await getRepository(Department).findById(dto.departmentId);
      if (!dept || !dept.isActive || !dept.isServiceable) {
        throw httpError(400, 'Departamento de destino inválido ou indisponível.', 'INVALID_DEPARTMENT');
      }
      targetDepartmentId = dept.id;
      targetDepartmentName = dept.name;
    }

    const previousDepartment = ticket.department;
    const now = new Date();

    const [updated] = await ticketRepo.update(
      { id: ticket.id },
      {
        status: 'Aguardando',
        departmentId: targetDepartmentId,
        department: targetDepartmentName,
        acceptedById: targetUserId,
        acceptedByName: targetUserName,
        unreadCount: 1,
        isHibernated: false,
        notifiedLevels: [],
        unassignedDepartmentNotifiedAt: null,
        waitingDepartmentNotifiedAt: null,
      },
    );

    const destinationLabel = targetUserName
      ? `${targetUserName} (${targetDepartmentName})`
      : targetDepartmentName;

    const transferMessage = await getRepository(Message).insert({
      ticketId: ticket.id,
      channelId: ticket.channelId,
      clientId: ticket.clientId,
      senderUserId: actor.userId,
      body: `Atendimento transferido por ${actor.username} para ${destinationLabel}.${dto.notes?.trim() ? ` Obs: ${dto.notes.trim()}` : ''}`,
      type: 'transfer',
      direction: 'system',
      visibility: 'public',
      timestamp: now,
      status: 'sent',
      delivered: true,
      read: true,
      notes: dto.notes?.trim() || null,
      transferredFrom: previousDepartment,
      transferredTo: targetDepartmentName,
      targetUser: targetUserName,
      metadata: { event: 'ticket-transferred' },
    });

    const result = updated || ticket;
    socketEmitter.emitToTickets('ticket:transferred', {
      ticketId: result.id,
      ticket: result,
      transferMessage,
      fromDepartment: previousDepartment,
      toDepartment: targetDepartmentName,
      targetUserId,
      targetUserName,
    });

    return { ticket: result, transferMessage };
  }
}
