import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface SetClientCompaniesUseCaseDTO {
  clientId: string;
  companies: Array<{ companyId: string; isPrimary?: boolean; roleLabel?: string | null }>;
}

const uuid = Joi.string().guid({ version: ['uuidv4', 'uuidv5'] });

export const setClientCompaniesSchema = {
  [Segments.PARAMS]: Joi.object({ clientId: uuid.required() }).required(),
  [Segments.BODY]: Joi.object({
    companies: Joi.array().items(Joi.object({
      companyId: uuid.required(),
      isPrimary: Joi.boolean().default(false),
      roleLabel: Joi.string().trim().max(120).allow('', null),
    })).unique('companyId').max(100).required(),
  }).required(),
};
