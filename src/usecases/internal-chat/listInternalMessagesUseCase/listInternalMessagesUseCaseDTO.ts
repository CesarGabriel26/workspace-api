import Joi from 'joi';
import { RequestValidatorSchema, Segments } from '../../../middleware/request-validator.middleware';

export interface ListInternalMessagesDTO {
  chatId: string;
  limit: number;
  before?: string;
}

export const listInternalMessagesSchema: Partial<RequestValidatorSchema> = {
  [Segments.PARAMS]: Joi.object({
    chatId: Joi.string().uuid().required(),
  }),
  [Segments.QUERY]: Joi.object({
    limit: Joi.number().integer().min(1).max(100).default(40),
    before: Joi.string().uuid().optional(),
  }),
};
