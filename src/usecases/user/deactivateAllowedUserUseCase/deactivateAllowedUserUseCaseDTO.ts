import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export const deactivateAllowedUserSchema = {
  [Segments.PARAMS]: Joi.object({
    userId: Joi.string().uuid().required(),
  }).required(),
};
