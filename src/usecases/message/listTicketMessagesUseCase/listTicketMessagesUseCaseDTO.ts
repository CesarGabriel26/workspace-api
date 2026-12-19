import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface ListTicketMessagesUseCaseDTO {
  ticketId: string;
  page: number;
  pageSize: number;
  before?: string;
  limit?: number;
  includeInternal: boolean;
}

export const listTicketMessagesSchema = {
  [Segments.PARAMS]: Joi.object({
    ticketId: Joi.string().uuid().required(),
  }).required(),
  [Segments.QUERY]: Joi.object({
    page: Joi.number().integer().min(1).default(1),
    pageSize: Joi.number().integer().min(1).max(100).default(40),
    before: Joi.string().max(120),
    limit: Joi.number().integer().min(1).max(100),
    includeInternal: Joi.boolean().default(true),
  }),
};
