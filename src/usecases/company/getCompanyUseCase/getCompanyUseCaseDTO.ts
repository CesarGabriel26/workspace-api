import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface GetCompanyUseCaseDTO {
  companyId: string;
}

export const getCompanySchema = {
  [Segments.PARAMS]: Joi.object({
    companyId: Joi.string().guid({ version: ['uuidv4', 'uuidv5'] }).required(),
  }).required(),
};
