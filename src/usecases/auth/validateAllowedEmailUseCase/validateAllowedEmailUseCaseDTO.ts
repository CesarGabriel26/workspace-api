import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export const validateAllowedEmailSchema = {
  [Segments.PARAMS]: Joi.object({
    email: Joi.string().trim().lowercase().email().required(),
  }).required(),
};
