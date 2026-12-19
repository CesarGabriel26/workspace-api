import { getRepository } from '@raymondfox/lite-orm';
import { Client } from '../../../entities';
import { ListClientsUseCaseDTO } from './listClientsUseCaseDTO';

export default class ListClientsUseCase {
  async execute(dto: ListClientsUseCaseDTO) {
    const filters = dto.search
      ? { $or: [
          { name: { $ilike: `%${dto.search}%` } },
          { pushname: { $ilike: `%${dto.search}%` } },
          { phone: { $ilike: `%${dto.search}%` } },
          { lid: { $ilike: `%${dto.search}%` } },
        ] }
      : {};

    return getRepository(Client).paginate({
      page: dto.page,
      pageSize: dto.pageSize,
      filters,
      sort: { updatedAt: 'desc' },
    });
  }
}
