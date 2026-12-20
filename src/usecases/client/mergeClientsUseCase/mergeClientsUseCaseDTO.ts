import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface MergeClientsDTO {
  targetClientId: string;
}

export const mergeClientsSchema = {
  [Segments.PARAMS]: Joi.object({
    clientId: Joi.string().uuid().required(),
  }).required(),
  [Segments.BODY]: Joi.object({
    targetClientId: Joi.string().uuid().required(),
  }).required(),
};
