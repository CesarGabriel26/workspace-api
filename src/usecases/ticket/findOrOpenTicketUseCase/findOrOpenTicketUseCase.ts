import { getRepository } from '@raymondfox/lite-orm';
import { Channel, Client, ClientCompany, Department, Ticket } from '../../../entities';
import { socketEmitter } from '../../../services/realtime/socket-emitter.service';
import { httpError } from '../../../utils/http-error.util';
import ReopenTicketUseCase from '../reopenTicketUseCase/reopenTicketUseCase';
import { ACTIVE_TICKET_STATUSES, TicketActor } from '../ticket.helpers';
import { FindOrOpenTicketDTO } from './findOrOpenTicketUseCaseDTO';

export default class FindOrOpenTicketUseCase {
  async execute(dto: FindOrOpenTicketDTO, actor: TicketActor) {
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
      filters: { clientId: client.id, channelId: channel.id, status: { $in: ACTIVE_TICKET_STATUSES } },
    });
    if (existingOpen) {
      return { action: 'found-open' as const, ticket: existingOpen };
    }

    const latestClosed = await ticketRepo.findOne({
      filters: { clientId: client.id, channelId: channel.id, status: 'Encerrado' },
      sort: { closedAt: 'desc' },
    });

    if (latestClosed && latestClosed.resolutionStatus === 'em_andamento') {
      const reopened = await new ReopenTicketUseCase().execute(latestClosed.id, actor);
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
}
