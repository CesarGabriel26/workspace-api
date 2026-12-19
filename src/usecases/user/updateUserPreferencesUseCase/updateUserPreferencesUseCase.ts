import { getRepository } from '@raymondfox/lite-orm';
import { User } from '../../../entities';
import { socketEmitter } from '../../../services/realtime/socket-emitter.service';
import { sanitizeUser } from '../../../utils/user-serializer.util';
import {
  UpdateNotificationSettingsDTO,
  UpdateSignatureDTO,
  UpdateUserStatusDTO,
} from './updateUserPreferencesUseCaseDTO';

export default class UpdateUserPreferencesUseCase {
  async updateSignature(userId: string, dto: UpdateSignatureDTO) {
    const [updated] = await getRepository(User).update(
      { id: userId },
      { signatureEnabled: dto.signatureEnabled },
    );
    return updated ? sanitizeUser(updated) : { id: userId, signatureEnabled: dto.signatureEnabled };
  }

  async updateNotifications(userId: string, dto: UpdateNotificationSettingsDTO) {
    const patch: Partial<User> = {};
    if (dto.whatsappEnabled !== undefined) patch.whatsappEnabled = dto.whatsappEnabled;
    if (dto.phoneNumber !== undefined) patch.phoneNumber = dto.phoneNumber.trim();
    if (dto.notifyOnDuty !== undefined) patch.notifyOnDuty = dto.notifyOnDuty;
    if (dto.notifyOnBusinessHours !== undefined) patch.notifyOnBusinessHours = dto.notifyOnBusinessHours;
    if (dto.webPushNotifyOnDuty !== undefined) patch.webPushNotifyOnDuty = dto.webPushNotifyOnDuty;
    if (dto.webPushNotifyOnBusinessHours !== undefined) {
      patch.webPushNotifyOnBusinessHours = dto.webPushNotifyOnBusinessHours;
    }
    if (dto.notifyClientMessages !== undefined) patch.notifyClientMessages = dto.notifyClientMessages;

    const [updated] = await getRepository(User).update({ id: userId }, patch);
    return updated ? sanitizeUser(updated) : patch;
  }

  async updateStatus(userId: string, username: string, dto: UpdateUserStatusDTO) {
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
