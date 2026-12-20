import { randomUUID } from 'crypto';
import { getRepository } from '@raymondfox/lite-orm';
import { Company, Message, Task, TaskNotification, Ticket, User } from '../../../entities';
import { socketEmitter } from '../../../services/realtime/socket-emitter.service';
import { httpError } from '../../../utils/http-error.util';
import { TicketActor } from '../ticket.helpers';
import { CreateTaskFromTicketDTO } from './createTaskFromTicketUseCaseDTO';

export default class CreateTaskFromTicketUseCase {
  async execute(ticketId: string, dto: CreateTaskFromTicketDTO, actor: TicketActor) {
    const ticket = await getRepository(Ticket).findById(ticketId);
    if (!ticket) throw httpError(404, 'Atendimento não encontrado.', 'TICKET_NOT_FOUND');

    const assignee = await getRepository(User).findById(dto.assignedToId);
    if (!assignee || !assignee.isActive) {
      throw httpError(400, 'Responsável inválido ou inativo.', 'INVALID_ASSIGNEE');
    }

    const company = ticket.companyId ? await getRepository(Company).findById(ticket.companyId) : null;
    const taskCode = `TSK-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;
    const scheduledDate = dto.scheduledDate ? new Date(`${dto.scheduledDate.slice(0, 10)}T00:00:00.000Z`) : null;

    const task = await getRepository(Task).insert({
      taskCode,
      title: dto.title.trim(),
      description: dto.description ?? '',
      companyId: company?.id ?? null,
      companyName: company?.name ?? null,
      isInternal: Boolean(dto.isInternal),
      createdById: actor.userId,
      createdByName: actor.username,
      assignedToId: assignee.id,
      assignedToName: assignee.username,
      scheduledDate,
      scheduledTime: dto.scheduledTime ?? null,
      status: scheduledDate ? 'Agendado' : 'Hoje',
      ticketId: ticket.id,
      clientId: ticket.clientId,
      phoneNumber: ticket.phoneNumber ?? null,
    });

    const systemMessage = await getRepository(Message).insert({
      ticketId: ticket.id,
      channelId: ticket.channelId,
      clientId: ticket.clientId,
      senderUserId: actor.userId,
      body: `Tarefa "${task.title}" (${task.taskCode}) criada por ${actor.username} e atribuída a ${assignee.username}.`,
      type: 'system',
      direction: 'system',
      visibility: 'internal',
      timestamp: new Date(),
      status: 'sent',
      delivered: true,
      read: true,
      metadata: { event: 'task-created', taskId: task.id, taskCode: task.taskCode },
    });

    if (assignee.id !== actor.userId) {
      const notification = await getRepository(TaskNotification).insert({
        userId: assignee.id,
        taskId: task.id,
        type: 'assigned',
        role: 'assignee',
        message: `${actor.username} atribuiu a tarefa "${task.title}" a você a partir do atendimento #${ticket.code}.`,
        read: false,
        taskTitle: task.title,
        triggeredBy: actor.username,
      });

      socketEmitter.emitToUser(assignee.id, 'task:notification', notification);
    }

    socketEmitter.emitToTickets('message:received', {
      ticketId: ticket.id,
      message: systemMessage,
    });

    return { task, systemMessage };
  }
}
