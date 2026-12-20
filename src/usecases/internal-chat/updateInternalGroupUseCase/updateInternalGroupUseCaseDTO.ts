import Joi from 'joi';
import { RequestValidatorSchema, Segments } from '../../../middleware/request-validator.middleware';

export interface UpdateInternalGroupDTO {
  name?: string;
  icon?: string | null;
  addParticipantIds?: string[];
  removeParticipantId?: string;
}

export const updateInternalGroupSchema: Partial<RequestValidatorSchema> = {
  [Segments.PARAMS]: Joi.object({
    chatId: Joi.string().uuid().required(),
  }),
  [Segments.BODY]: Joi.object({
    name: Joi.string().trim().min(2).max(160).optional(),
    icon: Joi.string().trim().max(500).allow(null, '').optional(),
    addParticipantIds: Joi.array().items(Joi.string().uuid()).optional(),
    removeParticipantId: Joi.string().uuid().optional(),
  }).min(1),
};
