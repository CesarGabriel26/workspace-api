import Joi from 'joi';
import { RequestValidatorSchema, Segments } from '../../../middleware/request-validator.middleware';

export const getDepartmentSchema: Partial<RequestValidatorSchema> = {
  [Segments.PARAMS]: Joi.object({
    id: Joi.string().trim().min(1).required(),
  }),
};
