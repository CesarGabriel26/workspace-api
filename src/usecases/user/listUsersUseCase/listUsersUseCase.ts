import { getRepository } from '@raymondfox/lite-orm';
import { User } from '../../../entities';
import { sanitizeUser } from '../../../utils/user-serializer.util';
import { ListUsersUseCaseDTO } from './listUsersUseCaseDTO';

export default class ListUsersUseCase {
  async execute(dto: ListUsersUseCaseDTO, authenticatedUserId: string) {
    const filters: Record<string, unknown> = {};
    if (!dto.includeInactive) filters.isActive = true;
    if (dto.departmentId) filters.departmentId = dto.departmentId;
    if (dto.department) filters.department = dto.department;
    if (dto.whatsappEnabled !== undefined) filters.whatsappEnabled = dto.whatsappEnabled;
    if (dto.onlineOnly) filters.isOnline = true;

    const users = await getRepository(User).find({
      filters,
      sort: { username: 'asc' },
    });

    const filtered = dto.excludeCurrentUser
      ? users.filter((user) => user.id !== authenticatedUserId)
      : users;

    return filtered.map(sanitizeUser);
  }
}
