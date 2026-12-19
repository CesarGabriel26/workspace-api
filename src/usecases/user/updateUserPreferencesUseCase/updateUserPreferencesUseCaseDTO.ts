import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';
import { UserStatus } from '../../../entities';

export interface UpdateSignatureDTO {
  signatureEnabled: boolean;
}

export interface UpdateNotificationSettingsDTO {
  whatsappEnabled?: boolean;
  phoneNumber?: string;
  notifyOnDuty?: boolean;
  notifyOnBusinessHours?: boolean;
  webPushNotifyOnDuty?: boolean;
  webPushNotifyOnBusinessHours?: boolean;
  notifyClientMessages?: boolean;
}

export interface UpdateUserStatusDTO {
  userStatus: UserStatus;
}

export const updateSignatureSchema = {
  [Segments.BODY]: Joi.object({
    signatureEnabled: Joi.boolean().required(),
  }).required(),
};

export const updateNotificationSettingsSchema = {
  [Segments.BODY]: Joi.object({
    whatsappEnabled: Joi.boolean(),
    phoneNumber: Joi.string().trim().max(40).allow(''),
    notifyOnDuty: Joi.boolean(),
    notifyOnBusinessHours: Joi.boolean(),
    webPushNotifyOnDuty: Joi.boolean(),
    webPushNotifyOnBusinessHours: Joi.boolean(),
    notifyClientMessages: Joi.boolean(),
  })
    .min(1)
    .required(),
};

export const updateUserStatusSchema = {
  [Segments.BODY]: Joi.object({
    userStatus: Joi.string().valid('online', 'away', 'offline').required(),
  }).required(),
};
