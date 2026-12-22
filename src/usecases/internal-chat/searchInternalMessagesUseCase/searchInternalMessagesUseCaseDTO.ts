import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface SearchInternalMessagesDTO {
  q: string;
  chatId?: string;
  page: number;
  pageSize: number;
}

export const searchInternalMessagesSchema = {
  [Segments.QUERY]: Joi.object({
    q: Joi.string().trim().min(1).max(200).required(),
    chatId: Joi.string().uuid(),
    page: Joi.number().integer().min(1).default(1),
    pageSize: Joi.number().integer().min(1).max(100).default(25),
  }).required(),
};
