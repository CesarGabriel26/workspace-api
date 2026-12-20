import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export const getTechnicalSheetSchema = {
  [Segments.PARAMS]: Joi.object({
    companyId: Joi.string().uuid().required(),
  }).required(),
};
