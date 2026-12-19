import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface UpdateCompanyUseCaseDTO {
  companyId: string;
  code?: string | null;
  name?: string;
  tradeName?: string | null;
  cnpj?: string | null;
  address?: string | null;
  contacts?: string[];
  isActive?: boolean;
}

const uuid = Joi.string().guid({ version: ['uuidv4', 'uuidv5'] });

export const updateCompanySchema = {
  [Segments.PARAMS]: Joi.object({ companyId: uuid.required() }).required(),
  [Segments.BODY]: Joi.object({
    code: Joi.string().trim().max(64).allow('', null),
    name: Joi.string().trim().min(1).max(255),
    tradeName: Joi.string().trim().max(255).allow('', null),
    cnpj: Joi.string().trim().max(20).allow('', null),
    address: Joi.string().trim().max(5000).allow('', null),
    contacts: Joi.array().items(Joi.string().trim().min(1).max(255)).max(50),
    isActive: Joi.boolean(),
  }).min(1).required(),
};
