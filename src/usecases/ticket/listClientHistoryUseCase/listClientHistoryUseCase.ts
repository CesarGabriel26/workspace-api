import { getRepository } from '@raymondfox/lite-orm';
import { Client, Ticket } from '../../../entities';
import { httpError } from '../../../utils/http-error.util';
import { ListClientHistoryDTO } from './listClientHistoryUseCaseDTO';

export default class ListClientHistoryUseCase {
  async execute(clientId: string, query: ListClientHistoryDTO) {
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
