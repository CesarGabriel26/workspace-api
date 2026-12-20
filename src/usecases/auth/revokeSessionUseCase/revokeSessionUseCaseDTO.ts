import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export const revokeSessionSchema = {
  [Segments.PARAMS]: Joi.object({
    sessionId: Joi.string().uuid().required(),
  }).required(),
};
