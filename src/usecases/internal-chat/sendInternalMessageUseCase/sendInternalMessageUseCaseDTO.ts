import Joi from 'joi';
import { RequestValidatorSchema, Segments } from '../../../middleware/request-validator.middleware';

export interface SendInternalMessageDTO {
  body?: string;
  type?: string;
  replyToMessageId?: string | null;
  ptt?: boolean;
  seconds?: number;
  width?: number;
  height?: number;
  tempMessageId?: string | null;
}

export const sendInternalMessageSchema: Partial<RequestValidatorSchema> = {
  [Segments.PARAMS]: Joi.object({
    chatId: Joi.string().uuid().required(),
  }),
  [Segments.BODY]: Joi.object({
    body: Joi.string().allow('').max(10000).optional(),
    type: Joi.string().trim().max(40).optional(),
    replyToMessageId: Joi.string().uuid().allow(null, '').optional(),
    ptt: Joi.boolean().truthy('true').falsy('false').optional(),
    seconds: Joi.number().optional(),
    width: Joi.number().integer().optional(),
    height: Joi.number().integer().optional(),
    tempMessageId: Joi.string().trim().max(160).allow('', null).optional(),
  }),
};
