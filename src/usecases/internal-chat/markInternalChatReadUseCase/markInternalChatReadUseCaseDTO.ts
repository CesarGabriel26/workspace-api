import Joi from 'joi';
import { RequestValidatorSchema, Segments } from '../../../middleware/request-validator.middleware';

export const markInternalChatReadSchema: Partial<RequestValidatorSchema> = {
  [Segments.PARAMS]: Joi.object({
    chatId: Joi.string().uuid().required(),
  }),
};
