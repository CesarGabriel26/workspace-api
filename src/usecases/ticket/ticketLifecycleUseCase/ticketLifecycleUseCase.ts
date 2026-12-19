import { randomUUID } from 'crypto';
import { getRepository } from '@raymondfox/lite-orm';
import {
  BotMessage,
  Channel,
  Client,
  ClientCompany,
  Company,
  Department,
  Message,
  Task,
  TaskNotification,
  Ticket,
  User,
} from '../../../entities';
import { channelDispatcher } from '../../../services/channels/channel-dispatcher.service';
import { socketEmitter } from '../../../services/realtime/socket-emitter.service';
import { httpError } from '../../../utils/http-error.util';
import {
  AcceptTicketDTO,
  CloseTicketDTO,
  CreateTaskFromTicketDTO,
  FindOrOpenTicketDTO,
  HibernateTicketDTO,
  ListClosedTicketsDTO,
  MarkUnreadTicketDTO,
  TransferTicketDTO,
  UpdateTicketCompanyDTO,
} from './ticketLifecycleUseCaseDTO';

const ACTIVE_STATUSES = ['Aguardando', 'Atendendo'];
const DEFAULT_CLOSURE_MESSAGE =
  'Seu atendimento foi encerrado por {{atendente}}. Caso precise de algo mais, basta nos enviar uma nova mensagem!';

export interface TicketActor {
  userId: string;
  username: string;
  department: string;
  departmentId?: string | null;
}

export default class TicketLifecycleUseCase {
  async findOrOpen(dto: FindOrOpenTicketDTO, actor: TicketActor) {
    const ticketRepo = getRepository(Ticket);
    const clientRepo = getRepository(Client);
    const channelRepo = getRepository(Channel);
    const deptRepo = getRepository(Department);

    const [client, channel, department] = await Promise.all([
      clientRepo.findById(dto.clientId),
      channelRepo.findById(dto.channelId),
      deptRepo.findById(dto.departmentId),
    ]);

    if (!client) throw httpError(404, 'Cliente não encontrado.', 'CLIENT_NOT_FOUND');
    if (!channel || !channel.isActive) throw httpError(400, 'Canal inválido ou inativo.', 'INVALID_CHANNEL');
    if (!department || !department.isActive || !department.isServiceable) {
      throw httpError(400, 'Departamento inválido ou indisponível.', 'INVALID_DEPARTMENT');
    }

    const existingOpen = await ticketRepo.findOne({
      filters: { clientId: client.id, channelId: channel.id, status: { $in: ACTIVE_STATUSES } },
    });
    if (existingOpen) {
      return { action: 'found-open' as const, ticket: existingOpen };
    }

    const latestClosed = await ticketRepo.findOne({
      filters: { clientId: client.id, channelId: channel.id, status: 'Encerrado' },
      sort: { closedAt: 'desc' },
    });

    if (latestClosed && latestClosed.resolutionStatus === 'em_andamento') {
      const reopened = await this.reopen(latestClosed.id, actor);
      return { action: 'reopened' as const, ticket: reopened };
    }

    let companyId = dto.companyId ?? null;
    if (!companyId) {
      const primaryLink = await getRepository(ClientCompany).findOne({
        filters: { clientId: client.id, isPrimary: true },
      });
      companyId = primaryLink?.companyId ?? null;
    }

    const created = await ticketRepo.insert({
      clientId: client.id,
      channelId: channel.id,
      companyId,
      phoneNumber: client.phone ?? null,
      contactIdentifier: client.phone || client.email || client.name || client.id,
      originMetadata: {},
      departmentId: department.id,
      department: department.name,
      status: 'Atendendo',
      unreadCount: 0,
      acceptedById: actor.userId,
      acceptedByName: actor.username,
      openedAt: new Date(),
      isHibernated: false,
      notifiedLevels: [],
      invalidOptionCount: 0,
    });

    socketEmitter.emitToTickets('ticket:created', {
      ticket: created,
      client,
      channel: { id: channel.id, key: channel.key, name: channel.name, type: channel.type },
    });

    return { action: 'created' as const, ticket: created };
  }

  async accept(ticketId: string, dto: AcceptTicketDTO, actor: TicketActor) {
    const ticketRepo = getRepository(Ticket);
    const ticket = await ticketRepo.findById(ticketId);
    if (!ticket) throw httpError(404, 'Atendimento não encontrado.', 'TICKET_NOT_FOUND');

    if (ticket.status === 'Encerrado') {
      throw httpError(400, 'Não é possível aceitar um atendimento já encerrado. Reabra-o primeiro.', 'TICKET_CLOSED');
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

  async close(ticketId: string, dto: CloseTicketDTO, actor: TicketActor) {
    const ticketRepo = getRepository(Ticket);
    const messageRepo = getRepository(Message);

    const ticket = await ticketRepo.findById(ticketId);
    if (!ticket) throw httpError(404, 'Atendimento não encontrado.', 'TICKET_NOT_FOUND');
    if (ticket.status === 'Encerrado') {
      throw httpError(400, 'Este atendimento já está encerrado.', 'ALREADY_CLOSED');
    }

    const now = new Date();
    const [updated] = await ticketRepo.update(
      { id: ticket.id },
      {
        status: 'Encerrado',
        closedById: actor.userId,
        closedByName: actor.username,
        closedAt: now,
        closeReason: dto.closeReason.trim(),
        closeActivity: dto.closeActivity.trim(),
        resolutionStatus: dto.resolutionStatus,
        obs: dto.obs?.trim() || null,
        isHibernated: false,
        unreadCount: 0,
      },
    );

    const systemMessage = await messageRepo.insert({
      ticketId: ticket.id,
      channelId: ticket.channelId,
      clientId: ticket.clientId,
      senderUserId: actor.userId,
      body: `Atendimento encerrado por ${actor.username} (${dto.closeReason.trim()} - ${dto.closeActivity.trim()}).`,
      type: 'system',
      direction: 'system',
      visibility: 'public',
      timestamp: now,
      status: 'sent',
      delivered: true,
      read: true,
      metadata: {
        event: 'ticket-closed',
        resolutionStatus: dto.resolutionStatus,
      },
    });

    if (dto.sendClosureMessage !== false) {
      const [channel, client] = await Promise.all([
        getRepository(Channel).findById(ticket.channelId),
        getRepository(Client).findById(ticket.clientId),
      ]);

      if (channel && client) {
        const template = await this.resolveBotTemplate(channel.id, 'closure');
        if (!template || template.isEnabled) {
          const rawContent = template?.content || DEFAULT_CLOSURE_MESSAGE;
          const body = rawContent
            .replace(/\{\{\s*atendente\s*(?:\|[^}]*)?\}\}/gi, actor.username)
            .replace(/\{\{\s*nome\s*(?:\|[^}]*)?\}\}/gi, client.name || client.pushname || 'Cliente');

          const farewellMsg = await messageRepo.insert({
            ticketId: ticket.id,
            channelId: channel.id,
            clientId: client.id,
            senderUserId: actor.userId,
            body,
            type: 'text',
            direction: 'outbound',
            visibility: 'public',
            timestamp: new Date(),
            status: 'sent',
            delivered: false,
            read: false,
            botMessageKey: 'closure',
            metadata: {},
          });

          try {
            const dispatched = await channelDispatcher.sendMessage({
              channel,
              ticket: updated || ticket,
              client,
              message: farewellMsg,
            });
            if (dispatched.providerMessageId) {
              await messageRepo.update(
                { id: farewellMsg.id },
                {
                  providerMessageId: dispatched.providerMessageId,
                  waMessageId: channel.type === 'whatsapp' ? dispatched.providerMessageId : null,
                },
              );
            }
          } catch {
            // Falha na despedida não deve impedir o encerramento do ticket
          }
        }
      }
    }

    const result = updated || ticket;
    socketEmitter.emitToTickets('ticket:closed', {
      ticketId: result.id,
      ticket: result,
      closedById: actor.userId,
      closedByName: actor.username,
      closedAt: now.toISOString(),
      systemMessage,
    });

    return result;
  }

  async reopen(ticketId: string, actor: TicketActor) {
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
        status: { $in: ACTIVE_STATUSES },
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

  async transfer(ticketId: string, dto: TransferTicketDTO, actor: TicketActor) {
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

  async hibernate(ticketId: string, dto: HibernateTicketDTO) {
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

  async markRead(ticketId: string) {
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

  async markUnread(ticketId: string, dto: MarkUnreadTicketDTO) {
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

  async updateCompany(ticketId: string, dto: UpdateTicketCompanyDTO) {
    const ticketRepo = getRepository(Ticket);
    const ticket = await ticketRepo.findById(ticketId);
    if (!ticket) throw httpError(404, 'Atendimento não encontrado.', 'TICKET_NOT_FOUND');

    let company: Company | null = null;
    if (dto.companyId) {
      company = await getRepository(Company).findById(dto.companyId);
      if (!company || !company.isActive) {
        throw httpError(400, 'Empresa inválida ou inativa.', 'INVALID_COMPANY');
      }
    }

    const [updated] = await ticketRepo.update({ id: ticket.id }, { companyId: company?.id ?? null });

    if (company && dto.linkToClient !== false) {
      const linkRepo = getRepository(ClientCompany);
      const existingLink = await linkRepo.findOne({
        filters: { clientId: ticket.clientId, companyId: company.id },
      });
      if (!existingLink) {
        const hasPrimary = await linkRepo.findOne({
          filters: { clientId: ticket.clientId, isPrimary: true },
        });
        await linkRepo.insert({
          clientId: ticket.clientId,
          companyId: company.id,
          isPrimary: !hasPrimary,
          roleLabel: null,
        });
      }
    }

    const result = updated || ticket;
    socketEmitter.emitToTickets('ticket:company-updated', {
      ticketId: result.id,
      companyId: result.companyId,
      company: company ? { id: company.id, name: company.name, tradeName: company.tradeName, code: company.code } : null,
    });

    return result;
  }

  async listClosed(dto: ListClosedTicketsDTO) {
    const filters: Record<string, unknown> = { status: 'Encerrado' };

    if (dto.departmentId) filters.departmentId = dto.departmentId;
    if (dto.companyId) filters.companyId = dto.companyId;
    if (dto.channelId) filters.channelId = dto.channelId;
    if (dto.resolutionStatus) filters.resolutionStatus = dto.resolutionStatus;

    if (dto.startDate && dto.endDate) {
      filters.closedAt = { $between: [new Date(dto.startDate), new Date(dto.endDate)] };
    } else if (dto.startDate) {
      filters.closedAt = { $gte: new Date(dto.startDate) };
    } else if (dto.endDate) {
      filters.closedAt = { $lte: new Date(dto.endDate) };
    }

    return getRepository(Ticket).paginate({
      page: dto.page,
      pageSize: dto.pageSize,
      filters,
      sort: { closedAt: 'desc' },
      fields: {
        $include: [
          'id',
          'code',
          'clientId',
          'channelId',
          'companyId',
          'phoneNumber',
          'contactIdentifier',
          'departmentId',
          'department',
          'status',
          'acceptedById',
          'acceptedByName',
          'closedById',
          'closedByName',
          'openedAt',
          'closedAt',
          'closeReason',
          'closeActivity',
          'resolutionStatus',
          'obs',
          'client.name',
          'client.pushname',
          'company.name',
          'company.tradeName',
          'channel.key',
          'channel.name',
          'channel.type',
        ],
      },
    });
  }

  async listClientHistory(
    clientId: string,
    query: { status?: string; channelId?: string; page: number; pageSize: number },
  ) {
    const client = await getRepository(Client).findById(clientId);
    if (!client) throw httpError(404, 'Cliente não encontrado.', 'CLIENT_NOT_FOUND');

    const filters: Record<string, unknown> = { clientId: client.id };
    if (query.status) {
      filters.status = { $in: query.status.split(',').map((s) => s.trim()).filter(Boolean) };
    }
    if (query.channelId) {
      filters.channelId = query.channelId;
    }

    return getRepository(Ticket).paginate({
      page: query.page,
      pageSize: query.pageSize,
      filters,
      sort: { updatedAt: 'desc' },
      fields: {
        $include: [
          'id',
          'code',
          'channelId',
          'companyId',
          'department',
          'status',
          'acceptedByName',
          'closedByName',
          'openedAt',
          'closedAt',
          'closeReason',
          'closeActivity',
          'resolutionStatus',
          'obs',
          'company.name',
          'channel.key',
          'channel.name',
          'channel.type',
        ],
      },
    });
  }

  async createTaskFromTicket(ticketId: string, dto: CreateTaskFromTicketDTO, actor: TicketActor) {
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

  private async resolveBotTemplate(channelId: string, key: string): Promise<BotMessage | null> {
    const repo = getRepository(BotMessage);
    const channelSpecific = await repo.findOne({ filters: { channelId, key } });
    if (channelSpecific) return channelSpecific;
    return repo.findOne({ filters: { channelId: null, key } });
  }
}
