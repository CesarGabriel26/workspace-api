import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface ListClientsUseCaseDTO {
  search?: string;
  page: number;
  pageSize: number;
}

export const listClientsSchema = {
  [Segments.QUERY]: Joi.object({
    search: Joi.string().trim().max(120),
    page: Joi.number().integer().min(1).default(1),
    pageSize: Joi.number().integer().min(1).max(100).default(30),
  }).required(),
};
