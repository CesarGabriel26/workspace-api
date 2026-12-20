import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface UpdateChannelDTO {
  name?: string;
  isActive?: boolean;
  settings?: Record<string, unknown>;
}

export const updateChannelSchema = {
  [Segments.PARAMS]: Joi.object({
    channelId: Joi.string().uuid().required(),
  }).required(),
  [Segments.BODY]: Joi.object({
    name: Joi.string().trim().min(2).max(120),
    isActive: Joi.boolean(),
    settings: Joi.object(),
  })
    .min(1)
    .required(),
};
