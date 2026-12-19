import { getRepository } from '@raymondfox/lite-orm';
import { Company, Ticket } from '../../../entities';
import { ListCompanyTicketsUseCaseDTO } from './listCompanyTicketsUseCaseDTO';

export default class ListCompanyTicketsUseCase {
  async execute(dto: ListCompanyTicketsUseCaseDTO) {
    const company = await getRepository(Company).findById(dto.companyId);
    if (!company) {
      throw Object.assign(new Error('Empresa não encontrada.'), { status: 404, code: 'COMPANY_NOT_FOUND' });
    }

    return getRepository(Ticket).paginate({
      page: dto.page,
      pageSize: dto.pageSize,
      filters: { companyId: company.id },
      sort: { updatedAt: 'desc' },
      fields: { $include: [
        'id', 'code', 'clientId', 'channelId', 'phoneNumber', 'department', 'status',
        'openedAt', 'closedAt', 'updatedAt', 'client.name', 'client.pushname',
        'client.profilePicUrl', 'channel.name', 'channel.type',
      ] },
    });
  }
}
