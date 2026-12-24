import { getRepository } from '@raymondfox/lite-orm';
import { User } from '../../../entities';
import { httpError } from '../../../utils/http-error.util';
import { sanitizeUser } from '../../../utils/user-serializer.util';
import { normalizeUserWhatsAppPhone } from '../../../utils/whatsapp-phone.util';
import { UpdateNotificationSettingsDTO } from './updateNotificationSettingsUseCaseDTO';

export default class UpdateNotificationSettingsUseCase {
  async execute(userId: string, dto: UpdateNotificationSettingsDTO) {
    const repo = getRepository(User);
    const patch: Partial<User> = {};

    if (dto.whatsappEnabled !== undefined) patch.whatsappEnabled = dto.whatsappEnabled;
    if (dto.phoneNumber !== undefined) {
      patch.phoneNumber = normalizeUserWhatsAppPhone(dto.phoneNumber);
    }
    if (dto.notifyOnDuty !== undefined) patch.notifyOnDuty = dto.notifyOnDuty;
    if (dto.notifyOnBusinessHours !== undefined) patch.notifyOnBusinessHours = dto.notifyOnBusinessHours;
    if (dto.webPushNotifyOnDuty !== undefined) patch.webPushNotifyOnDuty = dto.webPushNotifyOnDuty;
    if (dto.webPushNotifyOnBusinessHours !== undefined) {
      patch.webPushNotifyOnBusinessHours = dto.webPushNotifyOnBusinessHours;
    }
    if (dto.notifyClientMessages !== undefined) patch.notifyClientMessages = dto.notifyClientMessages;

    if (dto.whatsappEnabled === true) {
      let effectivePhone = patch.phoneNumber;
      if (effectivePhone === undefined) {
        const existing = await repo.findOne({ filters: { id: userId } });
        effectivePhone = existing?.phoneNumber ? normalizeUserWhatsAppPhone(existing.phoneNumber) : '';
        if (effectivePhone && existing && existing.phoneNumber !== effectivePhone) {
          patch.phoneNumber = effectivePhone;
        }
      }
      if (!effectivePhone) {
        throw httpError(
          400,
          'Informe um telefone válido com DDD para ativar notificações por WhatsApp.',
          'PHONE_NUMBER_REQUIRED',
        );
      }
    }

    const [updated] = await repo.update({ id: userId }, patch);
    return updated ? sanitizeUser(updated) : patch;
  }
}
