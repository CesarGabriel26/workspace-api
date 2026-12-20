import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface UpdateSignatureDTO {
  signatureEnabled: boolean;
}

export const updateSignatureSchema = {
  [Segments.BODY]: Joi.object({
    signatureEnabled: Joi.boolean().required(),
  }).required(),
};
