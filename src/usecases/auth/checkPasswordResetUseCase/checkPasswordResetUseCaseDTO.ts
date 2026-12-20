import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface CheckPasswordResetDTO {
  email: string;
}

export const checkPasswordResetSchema = {
  [Segments.BODY]: Joi.object({
    email: Joi.string().trim().lowercase().email().required(),
  }).required(),
};
