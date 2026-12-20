import { getRepository } from '@raymondfox/lite-orm';
import { User } from '../../../entities';
import { socketEmitter } from '../../../services/realtime/socket-emitter.service';
import { sanitizeUser } from '../../../utils/user-serializer.util';
import { UpdateUserStatusDTO } from './updateUserStatusUseCaseDTO';

export default class UpdateUserStatusUseCase {
  async execute(userId: string, username: string, dto: UpdateUserStatusDTO) {
    const now = new Date();
    const isOnline = dto.userStatus !== 'offline';
    const [updated] = await getRepository(User).update(
      { id: userId },
      {
        userStatus: dto.userStatus,
        isOnline,
        lastSeen: now,
      },
    );

    socketEmitter.emitToTickets('user:status-changed', {
      userId,
      username,
      isOnline,
      userStatus: dto.userStatus,
      lastSeen: now.toISOString(),
    });

    return updated ? sanitizeUser(updated) : { id: userId, userStatus: dto.userStatus, isOnline, lastSeen: now };
  }
}
