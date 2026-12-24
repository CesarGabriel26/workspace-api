import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface UpdateNotificationSettingsDTO {
  whatsappEnabled?: boolean;
  phoneNumber?: string | null;
  notifyOnDuty?: boolean;
  notifyOnBusinessHours?: boolean;
  webPushNotifyOnDuty?: boolean;
  webPushNotifyOnBusinessHours?: boolean;
  notifyClientMessages?: boolean;
}

export const updateNotificationSettingsSchema = {
  [Segments.BODY]: Joi.object({
    whatsappEnabled: Joi.boolean(),
    phoneNumber: Joi.string().trim().max(40).allow('', null),
    notifyOnDuty: Joi.boolean(),
    notifyOnBusinessHours: Joi.boolean(),
    webPushNotifyOnDuty: Joi.boolean(),
    webPushNotifyOnBusinessHours: Joi.boolean(),
    notifyClientMessages: Joi.boolean(),
  })
    .min(1)
    .required(),
};
