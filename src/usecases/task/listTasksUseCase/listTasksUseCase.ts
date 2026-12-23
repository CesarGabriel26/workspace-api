import { getRepository } from '@raymondfox/lite-orm';
import { Task } from '../../../entities';
import { workNotifications } from '../../../services/work-notifications.service';
import { ListTasksUseCaseDTO } from './listTasksUseCaseDTO';

export default class ListTasksUseCase {
  async execute(dto: ListTasksUseCaseDTO, viewerUserId?: string) {
    const filters: Record<string, unknown> = {};
    if (dto.assignedToId) filters.assignedToId = dto.assignedToId;
    if (dto.createdById) filters.createdById = dto.createdById;
    if (dto.status && dto.status !== 'Vencido') filters.status = dto.status;
    if (dto.status === 'Vencido') {
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      filters.status = { $in: ['Novo', 'Ciência', 'Agendado'] };
      filters.scheduledDate = { $lt: startOfToday };
    }
    if (dto.companyId) filters.companyId = dto.companyId;
    if (dto.ticketId) filters.ticketId = dto.ticketId;
    if (dto.clientId) filters.clientId = dto.clientId;
    if (dto.isInternal !== undefined) filters.isInternal = dto.isInternal;

    const watchersMap = await workNotifications.getWatchersMap('task');

    if (dto.watchedOnly && viewerUserId) {
      const watchedIds: string[] = [];
      for (const [taskId, userIds] of watchersMap.entries()) {
        if (userIds.includes(viewerUserId)) watchedIds.push(taskId);
      }
      if (watchedIds.length === 0) {
        return {
          items: [],
          pagination: {
            pageIndex: dto.page,
            pageSize: dto.pageSize,
            totalItems: 0,
            totalPages: 1,
          },
        };
      }
      filters.id = { $in: watchedIds };
    }

    const res = await getRepository(Task).paginate({
      page: dto.page,
      pageSize: dto.pageSize,
      filters,
      sort: { updatedAt: 'desc' },
    });

    return {
      ...res,
      items: (res.items || []).map((task) => {
        const watcherIds = watchersMap.get(task.id) || [];
        return {
          ...task,
          watcherIds,
          watchersCount: watcherIds.length,
          isWatching: viewerUserId ? watcherIds.includes(viewerUserId) : false,
        };
      }),
    };
  }
}
