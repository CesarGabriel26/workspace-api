import Joi from 'joi';
import { RequestValidatorSchema, Segments } from '../../../middleware/request-validator.middleware';

export interface CreateInternalGroupDTO {
  name: string;
  participantIds: string[];
  icon?: string | null;
}

export const createInternalGroupSchema: Partial<RequestValidatorSchema> = {
  [Segments.BODY]: Joi.object({
    name: Joi.string().trim().min(2).max(160).required(),
    participantIds: Joi.array().items(Joi.string().uuid()).default([]),
    icon: Joi.string().trim().max(500).allow(null, '').optional(),
  }),
};
