import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface RegisterUseCaseDTO {
  email: string;
  username: string;
  password: string;
  department?: string;
}

export const registerSchema = {
  [Segments.BODY]: Joi.object({
    email: Joi.string().trim().lowercase().email().required(),
    username: Joi.string().trim().min(2).max(120).required(),
    password: Joi.string().min(6).max(200).required(),
    department: Joi.string().trim().max(60).allow('', null),
  }).required(),
};
