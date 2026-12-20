import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface TogglePasswordResetDTO {
  isReset: boolean;
}

export const togglePasswordResetSchema = {
  [Segments.PARAMS]: Joi.object({
    userId: Joi.string().uuid().required(),
  }).required(),
  [Segments.BODY]: Joi.object({
    isReset: Joi.boolean().required(),
  }).required(),
};
