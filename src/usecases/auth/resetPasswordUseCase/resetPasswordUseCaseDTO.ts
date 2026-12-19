import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface CheckPasswordResetDTO {
  email: string;
}

export interface ResetPasswordDTO {
  email: string;
  newPassword: string;
}

export const checkPasswordResetSchema = {
  [Segments.BODY]: Joi.object({
    email: Joi.string().trim().lowercase().email().required(),
  }).required(),
};

export const resetPasswordSchema = {
  [Segments.BODY]: Joi.object({
    email: Joi.string().trim().lowercase().email().required(),
    newPassword: Joi.string().min(6).max(200).required(),
  }).required(),
};
