import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

const uuid = Joi.string().uuid();

export interface ListClientHistoryDTO {
  status?: string;
  channelId?: string;
  page: number;
  pageSize: number;
}

export const listClientHistorySchema = {
  [Segments.PARAMS]: Joi.object({
    clientId: uuid.required(),
  }).required(),
  [Segments.QUERY]: Joi.object({
    status: Joi.string().max(100),
    channelId: uuid,
    page: Joi.number().integer().min(1).default(1),
    pageSize: Joi.number().integer().min(1).max(100).default(20),
  }),
};
