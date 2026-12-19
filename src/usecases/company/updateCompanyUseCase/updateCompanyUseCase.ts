import { getRepository } from '@raymondfox/lite-orm';
import { Company } from '../../../entities';
import { UpdateCompanyUseCaseDTO } from './updateCompanyUseCaseDTO';

export default class UpdateCompanyUseCase {
  async execute(dto: UpdateCompanyUseCaseDTO) {
    const repository = getRepository(Company);
    const current = await repository.findById(dto.companyId);
    if (!current) {
      throw Object.assign(new Error('Empresa não encontrada.'), { status: 404, code: 'COMPANY_NOT_FOUND' });
    }

    const changes: Partial<Company> = {};
    if (dto.code !== undefined) changes.code = dto.code?.trim() || null;
    if (dto.name !== undefined) changes.name = dto.name.trim();
    if (dto.tradeName !== undefined) changes.tradeName = dto.tradeName?.trim() || null;
    if (dto.cnpj !== undefined) changes.cnpj = dto.cnpj?.trim() || null;
    if (dto.address !== undefined) changes.address = dto.address?.trim() || null;
    if (dto.contacts !== undefined) changes.contacts = dto.contacts.map((contact) => contact.trim()).filter(Boolean);
    if (dto.isActive !== undefined) changes.isActive = dto.isActive;

    try {
      const [updated] = await repository.update({ id: current.id }, changes);
      return updated ?? { ...current, ...changes };
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') {
        throw Object.assign(new Error('Já existe uma empresa com este código.'), { status: 409, code: 'COMPANY_ALREADY_EXISTS' });
      }
      throw error;
    }
  }
}
