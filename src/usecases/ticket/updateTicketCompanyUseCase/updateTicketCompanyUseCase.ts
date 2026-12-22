import { getRepository } from '@raymondfox/lite-orm';
import { ClientCompany, Company, Ticket } from '../../../entities';
import { socketEmitter } from '../../../services/realtime/socket-emitter.service';
import { httpError } from '../../../utils/http-error.util';
import { UpdateTicketCompanyDTO } from './updateTicketCompanyUseCaseDTO';

export default class UpdateTicketCompanyUseCase {
  async execute(ticketId: string, dto: UpdateTicketCompanyDTO) {
    const ticketRepo = getRepository(Ticket);
    const ticket = await ticketRepo.findById(ticketId);
    if (!ticket) throw httpError(404, 'Atendimento não encontrado.', 'TICKET_NOT_FOUND');

    let company: Company | null = null;
    if (dto.companyId) {
      company = await getRepository(Company).findById(dto.companyId);
      if (!company || !company.isActive) {
        throw httpError(400, 'Empresa inválida ou inativa.', 'INVALID_COMPANY');
      }
    }

    const [updated] = await ticketRepo.update({ id: ticket.id }, { companyId: company?.id ?? null });

    if (company && dto.linkToClient !== false) {
      const linkRepo = getRepository(ClientCompany);
      const existingLink = await linkRepo.findOne({
        filters: { clientId: ticket.clientId, companyId: company.id },
      });
      if (!existingLink) {
        const hasPrimary = await linkRepo.findOne({
          filters: { clientId: ticket.clientId, isPrimary: true },
        });
        await linkRepo.insert({
          clientId: ticket.clientId,
          companyId: company.id,
          isPrimary: !hasPrimary,
          roleLabel: null,
        });
      }
    }

    const result = updated || ticket;
    socketEmitter.emitToTickets('ticket:company-updated', {
      ticketId: result.id,
      companyId: result.companyId,
      company: company
        ? {
            id: company.id,
            name: company.name,
            tradeName: company.tradeName,
            code: company.code,
            cnpj: company.cnpj,
          }
        : null,
    });

    return result;
  }
}
