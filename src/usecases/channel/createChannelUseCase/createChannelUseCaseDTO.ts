import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';
import { ChannelType } from '../../../entities';

export interface CreateChannelDTO {
  key: string;
  name: string;
  type: ChannelType;
  isActive?: boolean;
  settings?: Record<string, unknown>;
}

export const createChannelSchema = {
  [Segments.BODY]: Joi.object({
    key: Joi.string()
      .trim()
      .lowercase()
      .pattern(/^[a-z0-9._-]+$/)
      .min(2)
      .max(80)
      .required(),
    name: Joi.string().trim().min(2).max(120).required(),
    type: Joi.string().valid('whatsapp', 'webchat', 'email', 'other').required(),
    isActive: Joi.boolean().default(true),
    settings: Joi.object().default({}),
  }).required(),
};
