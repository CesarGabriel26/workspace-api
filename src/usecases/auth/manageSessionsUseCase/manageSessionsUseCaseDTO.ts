import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export const renameSessionSchema = {
  [Segments.PARAMS]: Joi.object({
    sessionId: Joi.string().uuid().required(),
  }).required(),
  [Segments.BODY]: Joi.object({
    sessionName: Joi.string().trim().min(1).max(120).required(),
  }).required(),
};

export const revokeSessionSchema = {
  [Segments.PARAMS]: Joi.object({
    sessionId: Joi.string().uuid().required(),
  }).required(),
};
