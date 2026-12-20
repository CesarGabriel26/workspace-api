import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface SearchMessagesDTO {
  q: string;
  ticketId?: string;
  clientId?: string;
  companyId?: string;
  channelId?: string;
  page: number;
  pageSize: number;
}

const uuid = Joi.string().uuid();

export const searchMessagesSchema = {
  [Segments.QUERY]: Joi.object({
    q: Joi.string().trim().min(1).max(200).required(),
    ticketId: uuid,
    clientId: uuid,
    companyId: uuid,
    channelId: uuid,
    page: Joi.number().integer().min(1).default(1),
    pageSize: Joi.number().integer().min(1).max(100).default(25),
  }).required(),
};
