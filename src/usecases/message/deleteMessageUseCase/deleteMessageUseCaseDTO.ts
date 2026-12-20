import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export const deleteMessageSchema = {
  [Segments.PARAMS]: Joi.object({
    messageId: Joi.string().uuid().required(),
  }).required(),
};
