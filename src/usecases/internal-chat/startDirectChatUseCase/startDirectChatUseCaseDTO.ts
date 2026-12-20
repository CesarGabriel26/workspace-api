import Joi from 'joi';
import { RequestValidatorSchema, Segments } from '../../../middleware/request-validator.middleware';

export interface StartDirectChatDTO {
  targetUserId: string;
}

export const startDirectChatSchema: Partial<RequestValidatorSchema> = {
  [Segments.BODY]: Joi.object({
    targetUserId: Joi.string().uuid().required(),
  }),
};
