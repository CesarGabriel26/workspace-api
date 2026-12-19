import { getRepository } from '@raymondfox/lite-orm';
import { Channel, Client, Company, Department, Ticket } from '../../../entities';
import { socketEmitter } from '../../../services/realtime/socket-emitter.service';
import { httpError } from '../../../utils/http-error.util';
import { createTicketUseCaseDTO } from './createTicketUseCaseDTO';

const ACTIVE_TICKET_STATUSES = ['Aguardando', 'Atendendo'];

export default class CreateTicketUseCase {
  async execute(dto: createTicketUseCaseDTO, authenticatedUserId: string, authenticatedUsername?: string) {
    const clientRepository = getRepository(Client);
    const companyRepository = getRepository(Company);
    const channelRepository = getRepository(Channel);
    const departmentRepository = getRepository(Department);
    const ticketRepository = getRepository(Ticket);

    const client = await clientRepository.findById(dto.clientId);
    if (!client) {
      throw httpError(404, 'Cliente não encontrado.', 'CLIENT_NOT_FOUND');
    }

    const department = await departmentRepository.findById(dto.departmentId);
    if (!department || !department.isActive || !department.isServiceable) {
      throw httpError(400, 'Departamento inválido ou indisponível para atendimento.', 'INVALID_DEPARTMENT');
    }

    const channel = await channelRepository.findById(dto.channelId);
    if (!channel || !channel.isActive) {
      throw httpError(400, 'Canal inválido ou inativo.', 'INVALID_CHANNEL');
    }

    if (dto.companyId) {
      const company = await companyRepository.findById(dto.companyId);
      if (!company || !company.isActive) {
        throw httpError(400, 'Empresa inválida ou inativa.', 'INVALID_COMPANY');
      }
    }

    const existingTicket = await ticketRepository.findOne({
      filters: {
        clientId: client.id,
        channelId: channel.id,
        status: { $in: ACTIVE_TICKET_STATUSES },
      },
    });

    if (existingTicket) {
      throw httpError(409, 'Já existe um atendimento ativo para este cliente neste canal.', 'ACTIVE_TICKET_EXISTS');
    }

    try {
      const created = await ticketRepository.insert({
        clientId: client.id,
        channelId: channel.id,
        companyId: dto.companyId ?? null,
        phoneNumber: client.phone ?? null,
        contactIdentifier: client.phone || client.email || client.name || client.id,
        originMetadata: {},
        departmentId: department.id,
        department: department.name,
        status: 'Atendendo',
        unreadCount: 0,
        acceptedById: authenticatedUserId,
        acceptedByName: authenticatedUsername ?? null,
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

      return created;
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') {
        throw httpError(409, 'Já existe um atendimento ativo para este cliente neste canal.', 'ACTIVE_TICKET_EXISTS');
      }
      throw error;
    }
  }
}
