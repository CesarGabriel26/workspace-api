import { getRepository } from '@raymondfox/lite-orm';
import { Label, TicketLabel } from '../../../entities';
import { ListLabelsUseCaseDTO } from './listLabelsUseCaseDTO';

export default class ListLabelsUseCase {
  async execute(dto: ListLabelsUseCaseDTO) {
    if (!dto.ticketId) {
      return getRepository(Label).find({ sort: { name: 'asc' } });
    }

    const links = await getRepository(TicketLabel).find({ filters: { ticketId: dto.ticketId } });
    const labelIds = links.map((link) => link.labelId);
    if (labelIds.length === 0) return [];

    return getRepository(Label).find({
      filters: { id: { $in: labelIds } },
      sort: { name: 'asc' },
    });
  }
}
