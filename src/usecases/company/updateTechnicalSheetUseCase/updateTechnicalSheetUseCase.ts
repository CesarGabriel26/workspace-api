import { getRepository } from '@raymondfox/lite-orm';
import { Company } from '../../../entities';
import { httpError } from '../../../utils/http-error.util';
import { UpdateTechnicalSheetDTO } from './updateTechnicalSheetUseCaseDTO';

export default class UpdateTechnicalSheetUseCase {
  async execute(companyId: string, dto: UpdateTechnicalSheetDTO, userId: string) {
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
}
