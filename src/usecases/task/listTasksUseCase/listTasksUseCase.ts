import { getRepository } from '@raymondfox/lite-orm';
import { Task } from '../../../entities';
import { ListTasksUseCaseDTO } from './listTasksUseCaseDTO';

export default class ListTasksUseCase {
  async execute(dto: ListTasksUseCaseDTO) {
    const filters: Record<string, unknown> = { assignedToId: dto.assignedToId };
    if (dto.status) filters.status = dto.status;
    if (dto.companyId) filters.companyId = dto.companyId;
    if (dto.ticketId) filters.ticketId = dto.ticketId;
    if (dto.clientId) filters.clientId = dto.clientId;
    if (dto.isInternal !== undefined) filters.isInternal = dto.isInternal;

    return getRepository(Task).paginate({
      page: dto.page,
      pageSize: dto.pageSize,
      filters,
      sort: { updatedAt: 'desc' },
    });
  }
}
