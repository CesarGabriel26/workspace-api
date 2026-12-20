import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export const connectWhatsAppSchema = {
  [Segments.PARAMS]: Joi.object({
    channelId: Joi.string().uuid().required(),
  }).required(),
};
