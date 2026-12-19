import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface CreateCompanyUseCaseDTO {
  code?: string;
  name: string;
  tradeName?: string;
  cnpj?: string;
  address?: string;
  contacts: string[];
}

export const createCompanySchema = {
  [Segments.BODY]: Joi.object({
    code: Joi.string().trim().max(64).allow(''),
    name: Joi.string().trim().min(1).max(255).required(),
    tradeName: Joi.string().trim().max(255).allow('', null),
    cnpj: Joi.string().trim().max(20).allow('', null),
    address: Joi.string().trim().max(5000).allow('', null),
    contacts: Joi.array().items(Joi.string().trim().min(1).max(255)).max(50).default([]),
  }).required(),
};
