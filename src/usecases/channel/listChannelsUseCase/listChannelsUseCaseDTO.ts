import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface ListChannelsUseCaseDTO {
  type?: 'whatsapp' | 'webchat' | 'email' | 'other';
  isActive?: boolean;
}

export const listChannelsSchema = {
  [Segments.QUERY]: Joi.object({
    type: Joi.string().valid('whatsapp', 'webchat', 'email', 'other'),
    isActive: Joi.boolean(),
  }).required(),
};
