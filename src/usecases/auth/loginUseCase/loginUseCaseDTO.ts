import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface LoginUseCaseDTO {
  email: string;
  password: string;
  sessionName?: string;
}

export const loginSchema = {
  [Segments.BODY]: Joi.object({
    email: Joi.string().trim().lowercase().email().required(),
    password: Joi.string().min(1).max(200).required(),
    sessionName: Joi.string().trim().max(120).allow('', null),
  }).required(),
};
