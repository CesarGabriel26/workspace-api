import { getDatabase } from '@raymondfox/lite-orm';
import { Client, ClientCompany, Company } from '../../../entities';
import { httpError } from '../../../utils/http-error.util';

export default class LinkClientToCompanyUseCase {
  async execute(companyId: string, clientId: string, isPrimary = false, roleLabel?: string | null) {
    return getDatabase().transaction(async (_client, tx) => {
      const companyRepo = tx.getRepository(Company);
      const clientRepo = tx.getRepository(Client);
      const linkRepo = tx.getRepository(ClientCompany);
      const [company, client] = await Promise.all([companyRepo.findById(companyId), clientRepo.findById(clientId)]);
      if (!company || !company.isActive) throw httpError(404, 'Empresa não encontrada ou inativa.', 'COMPANY_NOT_FOUND');
      if (!client) throw httpError(404, 'Cliente não encontrado.', 'CLIENT_NOT_FOUND');

      const existing = await linkRepo.findOne({ filters: { companyId, clientId } });
      if (isPrimary) {
        const current = await linkRepo.find({ filters: { clientId, isPrimary: true } });
        for (const link of current) {
          if (link.companyId !== companyId) await linkRepo.update({ id: link.id }, { isPrimary: false });
        }
      }
      if (existing) {
        const [updated] = await linkRepo.update({ id: existing.id }, {
          isPrimary: isPrimary || existing.isPrimary,
          roleLabel: roleLabel?.trim() || existing.roleLabel || null,
        });
        return updated ?? existing;
      }
      return linkRepo.insert({ clientId, companyId, isPrimary, roleLabel: roleLabel?.trim() || null });
    });
  }
}
