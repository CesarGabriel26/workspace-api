import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface SearchKbArticlesDTO {
  q?: string;
  category?: string;
  page: number;
  limit: number;
}

export const searchKbArticlesSchema = {
  [Segments.QUERY]: Joi.object({
    q: Joi.string().trim().allow('').max(200).default(''),
    category: Joi.string().trim().allow('').max(160).default(''),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(50).default(20),
    publicOnly: Joi.boolean().truthy('1', 'true').falsy('0', 'false', '').default(false),
  }),
};

export const getKbArticleBySlugSchema = {
  [Segments.PARAMS]: Joi.object({
    slug: Joi.string().trim().min(1).max(160).required(),
  }).required(),
};
