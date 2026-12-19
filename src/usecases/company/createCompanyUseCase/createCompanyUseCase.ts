import { getRepository } from '@raymondfox/lite-orm';
import { Company } from '../../../entities';
import { CreateCompanyUseCaseDTO } from './createCompanyUseCaseDTO';

export default class CreateCompanyUseCase {
  async execute(dto: CreateCompanyUseCaseDTO) {
    const code = dto.code?.trim() || null;
    const companyCode = code;
    const tradeName = dto.tradeName?.trim() || null;
    const cnpj = dto.cnpj?.trim() || null;
    const address = dto.address?.trim() || null;
    try {
      return await getRepository(Company).insert({
        code: companyCode,
        name: dto.name.trim(),
        tradeName,
        cnpj,
        address,
        contacts: dto.contacts.map((contact) => contact.trim()).filter(Boolean),
        isActive: true,
      });
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') {
        throw Object.assign(new Error('Já existe uma empresa com este código.'), { status: 409, code: 'COMPANY_ALREADY_EXISTS' });
      }
      throw error;
    }
  }
}
