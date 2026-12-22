import { getRepository } from '@raymondfox/lite-orm';
import { Company } from '../../../entities';
import { httpError } from '../../../utils/http-error.util';

export default class GetTechnicalSheetUseCase {
  async execute(companyId: string) {
    const company = await getRepository(Company).findById(companyId);
    if (!company) {
      throw httpError(404, 'Empresa não encontrada.', 'COMPANY_NOT_FOUND');
    }

    return {
      companyId: company.id,
      companyName: company.name,
      tradeName: company.tradeName ?? null,
      code: company.code ?? null,
      cnpj: company.cnpj ?? null,
      technicalSheet: company.technicalSheet ?? '',
      updatedBy: company.technicalSheetUpdatedBy ?? null,
      updatedAt: company.technicalSheetUpdatedAt ?? null,
    };
  }
}
