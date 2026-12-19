import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface ListDepartmentsUseCaseDTO {
  isActive?: boolean;
  isServiceable?: boolean;
}

export const listDepartmentsSchema = {
  [Segments.QUERY]: Joi.object({
    isActive: Joi.boolean(),
    isServiceable: Joi.boolean(),
  }).required(),
};
