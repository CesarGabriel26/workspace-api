import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export const deactivateCompanySchema = {
  [Segments.PARAMS]: Joi.object({
    companyId: Joi.string().uuid().required(),
  }).required(),
};
