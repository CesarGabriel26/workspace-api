import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface ListCompaniesUseCaseDTO {
  search?: string;
  isActive?: boolean;
  hasCnpj?: boolean;
  page: number;
  pageSize: number;
}

export const listCompaniesSchema = {
  [Segments.QUERY]: Joi.object({
    search: Joi.string().trim().max(160),
    isActive: Joi.boolean(),
    hasCnpj: Joi.boolean(),
    page: Joi.number().integer().min(1).default(1),
    pageSize: Joi.number().integer().min(1).max(200).default(50),
  }).required(),
};
