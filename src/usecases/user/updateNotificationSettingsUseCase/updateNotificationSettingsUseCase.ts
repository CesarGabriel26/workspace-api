import { getRepository } from '@raymondfox/lite-orm';
import { User } from '../../../entities';
import { sanitizeUser } from '../../../utils/user-serializer.util';
import { UpdateNotificationSettingsDTO } from './updateNotificationSettingsUseCaseDTO';

export default class UpdateNotificationSettingsUseCase {
  async execute(userId: string, dto: UpdateNotificationSettingsDTO) {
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
}
