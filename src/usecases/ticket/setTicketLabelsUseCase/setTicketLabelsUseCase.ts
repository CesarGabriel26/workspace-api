import { getDatabase } from '@raymondfox/lite-orm';
import { Label, Ticket, TicketLabel } from '../../../entities';
import { SetTicketLabelsUseCaseDTO } from './setTicketLabelsUseCaseDTO';

export default class SetTicketLabelsUseCase {
  async execute(dto: SetTicketLabelsUseCaseDTO) {
    return getDatabase().transaction(async (_client, tx) => {
      const ticketRepository = tx.getRepository(Ticket);
      const ticket = await ticketRepository.findById(dto.ticketId);
      if (!ticket) {
        throw Object.assign(new Error('Atendimento não encontrado.'), { status: 404, code: 'TICKET_NOT_FOUND' });
      }

      const labelRepository = tx.getRepository(Label);
      const labels = dto.labelIds.length ? await labelRepository.find({ filters: { id: { $in: dto.labelIds } } }) : [];
      if (labels.length !== dto.labelIds.length) {
        throw Object.assign(new Error('Uma ou mais etiquetas não foram encontradas.'), { status: 400, code: 'INVALID_LABELS' });
      }

      const linkRepository = tx.getRepository(TicketLabel);
      await linkRepository.delete({ ticketId: ticket.id });
      for (const labelId of dto.labelIds) {
        await linkRepository.insert({ ticketId: ticket.id, labelId });
      }

      return labels;
    });
  }
}
