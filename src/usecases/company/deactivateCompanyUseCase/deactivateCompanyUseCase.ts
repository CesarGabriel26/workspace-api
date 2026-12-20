import { getRepository } from '@raymondfox/lite-orm';
import { Company } from '../../../entities';
import { httpError } from '../../../utils/http-error.util';

export default class DeactivateCompanyUseCase {
  async execute(companyId: string) {
    const repo = getRepository(Company);
    const company = await repo.findById(companyId);
    if (!company) {
      throw httpError(404, 'Empresa não encontrada.', 'COMPANY_NOT_FOUND');
    }

    await repo.update({ id: companyId }, { isActive: false });
    return { message: 'Empresa desativada com sucesso.', companyId };
  }
}
