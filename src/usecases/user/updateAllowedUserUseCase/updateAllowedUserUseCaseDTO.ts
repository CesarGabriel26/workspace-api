import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface UpdateAllowedUserDTO {
  email?: string;
  username?: string;
  departmentId?: string;
  role?: 'agent' | 'supervisor' | 'admin';
  isActive?: boolean;
  isEmailAllowed?: boolean;
}

export const updateAllowedUserSchema = {
  [Segments.PARAMS]: Joi.object({
    userId: Joi.string().uuid().required(),
  }).required(),
  [Segments.BODY]: Joi.object({
    email: Joi.string().trim().lowercase().email(),
    username: Joi.string().trim().min(2).max(120),
    departmentId: Joi.string().uuid(),
    role: Joi.string().valid('agent', 'supervisor', 'admin'),
    isActive: Joi.boolean(),
    isEmailAllowed: Joi.boolean(),
  })
    .min(1)
    .required(),
};
