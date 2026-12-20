import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface EditMessageDTO {
  body: string;
}

export const editMessageSchema = {
  [Segments.PARAMS]: Joi.object({
    messageId: Joi.string().uuid().required(),
  }).required(),
  [Segments.BODY]: Joi.object({
    body: Joi.string().trim().min(1).max(10_000).required(),
  }).required(),
};
