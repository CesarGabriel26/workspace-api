import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface UpdateTechnicalSheetDTO {
  technicalSheet: string | null;
}

export const companyIdParamSchema = {
  [Segments.PARAMS]: Joi.object({
    companyId: Joi.string().uuid().required(),
  }).required(),
};

export const updateTechnicalSheetSchema = {
  [Segments.PARAMS]: Joi.object({
    companyId: Joi.string().uuid().required(),
  }).required(),
  [Segments.BODY]: Joi.object({
    technicalSheet: Joi.string().max(500_000).allow('', null).required(),
  }).required(),
};
