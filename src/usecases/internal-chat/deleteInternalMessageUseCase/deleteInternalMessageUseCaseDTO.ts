import Joi from 'joi';
import { RequestValidatorSchema, Segments } from '../../../middleware/request-validator.middleware';

export const deleteInternalMessageSchema: Partial<RequestValidatorSchema> = {
  [Segments.PARAMS]: Joi.object({
    messageId: Joi.string().uuid().required(),
  }),
};
