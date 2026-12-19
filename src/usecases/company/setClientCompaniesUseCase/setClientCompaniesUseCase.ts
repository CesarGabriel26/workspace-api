import { getDatabase } from '@raymondfox/lite-orm';
import { Client, ClientCompany, Company } from '../../../entities';
import { SetClientCompaniesUseCaseDTO } from './setClientCompaniesUseCaseDTO';

export default class SetClientCompaniesUseCase {
  async execute(dto: SetClientCompaniesUseCaseDTO) {
    const primaryCount = dto.companies.filter((link) => link.isPrimary === true).length;
    if (primaryCount > 1) {
      throw Object.assign(new Error('Um cliente pode ter apenas uma empresa principal.'), { status: 400, code: 'MULTIPLE_PRIMARY_COMPANIES' });
    }

    return getDatabase().transaction(async (_client, tx) => {
      const clientRepository = tx.getRepository(Client);
      const companyRepository = tx.getRepository(Company);
      const linkRepository = tx.getRepository(ClientCompany);

      const client = await clientRepository.findById(dto.clientId);
      if (!client) {
        throw Object.assign(new Error('Cliente não encontrado.'), { status: 404, code: 'CLIENT_NOT_FOUND' });
      }

      const companyIds = dto.companies.map((link) => link.companyId);
      if (new Set(companyIds).size !== companyIds.length) {
        throw Object.assign(new Error('A mesma empresa não pode ser vinculada mais de uma vez.'), { status: 400, code: 'DUPLICATE_COMPANY_LINK' });
      }
      const companies = companyIds.length
        ? await companyRepository.find({ filters: { id: { $in: companyIds }, isActive: true } })
        : [];
      if (companies.length !== companyIds.length) {
        throw Object.assign(new Error('Uma ou mais empresas não existem ou estão inativas.'), { status: 400, code: 'INVALID_COMPANIES' });
      }

      const currentLinks = await linkRepository.find({ filters: { clientId: client.id } });
      const currentPrimary = currentLinks.find((link) => link.isPrimary);
      const requestedPrimary = dto.companies.find((link) => link.isPrimary === true);
      if (currentPrimary && requestedPrimary && currentPrimary.companyId !== requestedPrimary.companyId) {
        await linkRepository.update(
          { clientId: client.id, companyId: currentPrimary.companyId },
          { isPrimary: false },
        );
      }

      await linkRepository.delete({ clientId: client.id });
      for (const link of dto.companies) {
        await linkRepository.insert({
          clientId: client.id,
          companyId: link.companyId,
          isPrimary: link.isPrimary ?? false,
          roleLabel: link.roleLabel?.trim() || null,
        });
      }

      return linkRepository.find({ filters: { clientId: client.id } });
    });
  }
}
