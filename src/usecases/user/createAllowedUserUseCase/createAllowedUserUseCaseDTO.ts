import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface CreateAllowedUserDTO {
  email: string;
  username?: string;
  departmentId: string;
  role?: 'agent' | 'supervisor' | 'admin';
}

export const createAllowedUserSchema = {
  [Segments.BODY]: Joi.object({
    email: Joi.string().trim().lowercase().email().required(),
    username: Joi.string().trim().min(2).max(120),
    departmentId: Joi.string().uuid().required(),
    role: Joi.string().valid('agent', 'supervisor', 'admin').default('agent'),
  }).required(),
};
