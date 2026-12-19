import { getRepository } from '@raymondfox/lite-orm';
import { Company } from '../../../entities';
import { GetCompanyUseCaseDTO } from './getCompanyUseCaseDTO';

export default class GetCompanyUseCase {
  async execute(dto: GetCompanyUseCaseDTO) {
    const company = await getRepository(Company).findOne({
      filters: { id: dto.companyId },
      fields: {
        $include: [
          'id', 'code', 'name', 'tradeName', 'cnpj', 'address', 'contacts', 'isActive',
          'createdAt', 'updatedAt',
        ],
      },
    });
    if (!company) {
      throw Object.assign(new Error('Empresa não encontrada.'), { status: 404, code: 'COMPANY_NOT_FOUND' });
    }
    return company;
  }
}
