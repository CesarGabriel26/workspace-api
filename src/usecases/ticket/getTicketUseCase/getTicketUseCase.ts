import { getRepository } from '@raymondfox/lite-orm';
import { Ticket } from '../../../entities';
import { GetTicketUseCaseDTO } from './getTicketUseCaseDTO';

export default class GetTicketUseCase {
  async execute(dto: GetTicketUseCaseDTO) {
    const ticket = await getRepository(Ticket).findOne({
      filters: { id: dto.ticketId },
      fields: {
        $include: [
          'id', 'code', 'clientId', 'channelId', 'companyId', 'phoneNumber',
          'departmentId', 'department', 'status', 'unreadCount', 'acceptedById',
          'acceptedByName', 'closedById', 'closedByName', 'openedAt', 'closedAt',
          'closeReason', 'closeActivity', 'resolutionStatus', 'obs', 'isHibernated',
          'createdAt', 'updatedAt', 'client.id', 'client.name', 'client.pushname',
          'client.phone', 'client.profilePicUrl', 'company.id', 'company.name',
          'company.tradeName', 'company.code', 'company.cnpj',
          'channel.id', 'channel.key', 'channel.name', 'channel.type',
          'acceptedBy.id', 'acceptedBy.username', 'closedBy.id', 'closedBy.username',
          'labels.id', 'labels.name', 'labels.color',
        ],
      },
    });
    if (!ticket) {
      throw Object.assign(new Error('Atendimento não encontrado.'), { status: 404, code: 'TICKET_NOT_FOUND' });
    }
    return ticket;
  }
}
