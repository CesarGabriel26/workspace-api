import Joi from 'joi';
import { RequestValidatorSchema, Segments } from '../../../middleware/request-validator.middleware';

export interface EditInternalMessageDTO {
  body: string;
}

export const editInternalMessageSchema: Partial<RequestValidatorSchema> = {
  [Segments.PARAMS]: Joi.object({
    messageId: Joi.string().uuid().required(),
  }),
  [Segments.BODY]: Joi.object({
    body: Joi.string().trim().min(1).max(10000).required(),
  }),
};
