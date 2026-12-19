import { getRepository } from '@raymondfox/lite-orm';
import { Company } from '../../../entities';
import { ListCompaniesUseCaseDTO } from './listCompaniesUseCaseDTO';

export default class ListCompaniesUseCase {
  async execute(dto: ListCompaniesUseCaseDTO) {
    const filters: Record<string, unknown> = {};
    if (dto.isActive !== undefined) filters.isActive = dto.isActive;
    if (dto.search) {
      filters.$or = [
        { name: { $ilike: `%${dto.search}%` } },
        { tradeName: { $ilike: `%${dto.search}%` } },
        { code: { $ilike: `%${dto.search}%` } },
      ];
    }

    return getRepository(Company).paginate({
      page: dto.page,
      pageSize: dto.pageSize,
      filters,
      sort: { name: 'asc' },
      fields: { $exclude: ['clientLinks', 'clients', 'tickets'] },
    });
  }
}
