import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface SendAiChatMessageDTO { message: string; }

export const sendAiChatMessageSchema = {
  [Segments.BODY]: Joi.object({
    message: Joi.string().trim().min(1).max(8000).required(),
  }).required(),
};
