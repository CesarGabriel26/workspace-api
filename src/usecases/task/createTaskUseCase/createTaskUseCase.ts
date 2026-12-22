import { getRepository } from '@raymondfox/lite-orm';
import { randomUUID } from 'crypto';
import { Company, Client, Task, Ticket, User } from '../../../entities';
import { workNotifications } from '../../../services/work-notifications.service';
import { CreateTaskUseCaseDTO } from './createTaskUseCaseDTO';

function httpError(status: number, message: string, code: string) {
  return Object.assign(new Error(message), { status, code });
}

export default class CreateTaskUseCase {
  async execute(dto: CreateTaskUseCaseDTO, authenticatedUserId: string) {
    const userRepository = getRepository(User);
    const taskRepository = getRepository(Task);
    const assignee = await userRepository.findById(dto.assignedToId);
    if (!assignee || !assignee.isActive) {
      throw httpError(400, 'Responsável inválido ou inativo.', 'INVALID_ASSIGNEE');
    }

    let company: Company | null = null;
    if (dto.companyId) {
      company = await getRepository(Company).findById(dto.companyId);
      if (!company || !company.isActive) {
        throw httpError(400, 'Empresa inválida ou inativa.', 'INVALID_COMPANY');
      }
    }

    let ticket: Ticket | null = null;
    if (dto.ticketId) {
      ticket = await getRepository(Ticket).findById(dto.ticketId);
      if (!ticket) throw httpError(400, 'Atendimento não encontrado.', 'INVALID_TICKET');
    }

    let client: Client | null = null;
    const clientId = dto.clientId ?? ticket?.clientId ?? null;
    if (clientId) {
      client = await getRepository(Client).findById(clientId);
      if (!client) throw httpError(400, 'Cliente não encontrado.', 'INVALID_CLIENT');
    }

    if (ticket && client && ticket.clientId !== client.id) {
      throw httpError(400, 'O cliente informado não pertence ao atendimento.', 'TICKET_CLIENT_MISMATCH');
    }

    const companyId = company?.id ?? ticket?.companyId ?? null;
    const companyName = company?.name ?? null;
    const phoneNumber = client?.phone ?? null;

    const taskCode = `TSK-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;
    const createdBy = await userRepository.findById(authenticatedUserId);
    const scheduledDate = dto.scheduledDate
      ? new Date(typeof dto.scheduledDate === 'string' ? `${dto.scheduledDate.slice(0, 10)}T00:00:00.000Z` : dto.scheduledDate)
      : null;
    const status = scheduledDate ? 'Agendado' : 'Hoje';

    const created = await taskRepository.insert({
      taskCode,
      title: dto.title,
      description: dto.description ?? '',
      companyId,
      companyName,
      isInternal: dto.isInternal,
      createdById: authenticatedUserId,
      createdByName: createdBy?.username ?? 'Usuário',
      assignedToId: assignee.id,
      assignedToName: assignee.username,
      scheduledDate,
      scheduledTime: dto.scheduledTime ?? null,
      status,
      ticketId: ticket?.id ?? null,
      clientId: client?.id ?? null,
      phoneNumber,
    });

    await workNotifications.addWatcher('task', created.id, authenticatedUserId);
    await workNotifications.addWatcher('task', created.id, assignee.id);
    await workNotifications.recordActivityAndNotify({
      entityType: 'task',
      entityId: created.id,
      actionType: 'created',
      actorId: authenticatedUserId,
      actorName: createdBy?.username ?? 'Usuário',
      message: `Criou a tarefa e atribuiu a ${assignee.username}`,
      cardCode: created.taskCode,
      cardTitle: created.title,
      boardLabel: 'Tarefas',
      listLabel: created.status,
      startedAt: created.createdAt,
      extraRecipientIds: [assignee.id],
    });

    return created;
  }
}
