import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface CreateAllowedUserDTO {
  email: string;
  username?: string;
  departmentId: string;
  role?: 'agent' | 'supervisor' | 'admin';
}

export interface UpdateAllowedUserDTO {
  email?: string;
  username?: string;
  departmentId?: string;
  role?: 'agent' | 'supervisor' | 'admin';
  isActive?: boolean;
  isEmailAllowed?: boolean;
}

export interface TogglePasswordResetDTO {
  isReset: boolean;
}

export const createAllowedUserSchema = {
  [Segments.BODY]: Joi.object({
    email: Joi.string().trim().lowercase().email().required(),
    username: Joi.string().trim().min(2).max(120),
    departmentId: Joi.string().uuid().required(),
    role: Joi.string().valid('agent', 'supervisor', 'admin').default('agent'),
  }).required(),
};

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

export const userIdParamSchema = {
  [Segments.PARAMS]: Joi.object({
    userId: Joi.string().uuid().required(),
  }).required(),
};

export const togglePasswordResetSchema = {
  [Segments.PARAMS]: Joi.object({
    userId: Joi.string().uuid().required(),
  }).required(),
  [Segments.BODY]: Joi.object({
    isReset: Joi.boolean().required(),
  }).required(),
};
