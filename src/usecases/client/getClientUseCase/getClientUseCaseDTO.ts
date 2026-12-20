import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export const getClientSchema = {
  [Segments.PARAMS]: Joi.object({
    clientId: Joi.string().uuid().required(),
  }).required(),
};
