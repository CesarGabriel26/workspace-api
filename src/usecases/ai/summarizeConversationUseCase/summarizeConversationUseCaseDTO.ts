import Joi from 'joi';
import { RequestValidatorSchema, Segments } from '../../../middleware/request-validator.middleware';

export interface SummarizeConversationDTO {
  ticketId: string;
  mode: 'summary' | 'task' | 'dev-request';
}

export const summarizeConversationSchema: Partial<RequestValidatorSchema> = {
  [Segments.BODY]: Joi.object({
    ticketId: Joi.string().uuid().required(),
    mode: Joi.string().valid('summary', 'task', 'dev-request').default('summary'),
  }),
};
