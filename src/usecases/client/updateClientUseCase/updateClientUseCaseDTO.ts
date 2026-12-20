import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface UpdateClientDTO {
  name?: string;
  phone?: string | null;
  email?: string | null;
}

export const updateClientSchema = {
  [Segments.PARAMS]: Joi.object({
    clientId: Joi.string().uuid().required(),
  }).required(),
  [Segments.BODY]: Joi.object({
    name: Joi.string().trim().min(1).max(255),
    phone: Joi.string().trim().max(64).allow('', null),
    email: Joi.string().trim().lowercase().email().allow('', null),
  })
    .min(1)
    .required(),
};
