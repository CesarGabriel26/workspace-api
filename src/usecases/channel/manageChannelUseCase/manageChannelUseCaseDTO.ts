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

export interface UpdateChannelDTO {
  name?: string;
  isActive?: boolean;
  settings?: Record<string, unknown>;
}

export const channelIdParamSchema = {
  [Segments.PARAMS]: Joi.object({
    channelId: Joi.string().uuid().required(),
  }).required(),
};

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
