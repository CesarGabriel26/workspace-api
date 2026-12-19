import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface ListCompanyTicketsUseCaseDTO {
  companyId: string;
  page: number;
  pageSize: number;
}

const uuid = Joi.string().guid({ version: ['uuidv4', 'uuidv5'] });

export const listCompanyTicketsSchema = {
  [Segments.PARAMS]: Joi.object({ companyId: uuid.required() }).required(),
  [Segments.QUERY]: Joi.object({
    page: Joi.number().integer().min(1).default(1),
    pageSize: Joi.number().integer().min(1).max(100).default(30),
  }).required(),
};
