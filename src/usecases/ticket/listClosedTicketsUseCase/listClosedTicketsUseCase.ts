import { getRepository } from '@raymondfox/lite-orm';
import { Ticket } from '../../../entities';
import { ListClosedTicketsDTO } from './listClosedTicketsUseCaseDTO';

export default class ListClosedTicketsUseCase {
  async execute(dto: ListClosedTicketsDTO) {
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
          'company.code',
          'company.cnpj',
          'channel.key',
          'channel.name',
          'channel.type',
        ],
      },
    });
  }
}
