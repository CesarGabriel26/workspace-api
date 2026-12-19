import { getRepository } from '@raymondfox/lite-orm';
import { Company } from '../../../entities';
import { httpError } from '../../../utils/http-error.util';
import { UpdateTechnicalSheetDTO } from './technicalSheetUseCaseDTO';

export default class TechnicalSheetUseCase {
  async get(companyId: string) {
    const company = await getRepository(Company).findById(companyId);
    if (!company) {
      throw httpError(404, 'Empresa não encontrada.', 'COMPANY_NOT_FOUND');
    }

    return {
      companyId: company.id,
      companyName: company.name,
      tradeName: company.tradeName ?? null,
      code: company.code ?? null,
      technicalSheet: company.technicalSheet ?? '',
      updatedBy: company.technicalSheetUpdatedBy ?? null,
      updatedAt: company.technicalSheetUpdatedAt ?? null,
    };
  }

  async update(companyId: string, dto: UpdateTechnicalSheetDTO, userId: string) {
    const repo = getRepository(Company);
    const company = await repo.findById(companyId);
    if (!company) {
      throw httpError(404, 'Empresa não encontrada.', 'COMPANY_NOT_FOUND');
    }

    const now = new Date();
    await repo.update(
      { id: companyId },
      {
        technicalSheet: dto.technicalSheet ?? '',
        technicalSheetUpdatedBy: userId,
        technicalSheetUpdatedAt: now,
      },
    );

    return {
      companyId: company.id,
      technicalSheet: dto.technicalSheet ?? '',
      updatedBy: userId,
      updatedAt: now,
    };
  }

  async deactivate(companyId: string) {
    const repo = getRepository(Company);
    const company = await repo.findById(companyId);
    if (!company) {
      throw httpError(404, 'Empresa não encontrada.', 'COMPANY_NOT_FOUND');
    }

    await repo.update({ id: companyId }, { isActive: false });
    return { message: 'Empresa desativada com sucesso.', companyId };
  }
}
