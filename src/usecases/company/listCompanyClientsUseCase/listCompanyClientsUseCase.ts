import { getRepository } from '@raymondfox/lite-orm';
import { ClientCompany, Company } from '../../../entities';
import { ListCompanyClientsUseCaseDTO } from './listCompanyClientsUseCaseDTO';

export default class ListCompanyClientsUseCase {
  async execute(dto: ListCompanyClientsUseCaseDTO) {
    const company = await getRepository(Company).findById(dto.companyId);
    if (!company) {
      throw Object.assign(new Error('Empresa não encontrada.'), { status: 404, code: 'COMPANY_NOT_FOUND' });
    }

    return getRepository(ClientCompany).paginate({
      page: dto.page,
      pageSize: dto.pageSize,
      filters: { companyId: company.id },
      sort: { createdAt: 'desc' },
      fields: { $include: [
        'id', 'clientId', 'companyId', 'isPrimary', 'roleLabel', 'createdAt',
        'client.name', 'client.pushname', 'client.phone', 'client.profilePicUrl',
      ] },
    });
  }
}
