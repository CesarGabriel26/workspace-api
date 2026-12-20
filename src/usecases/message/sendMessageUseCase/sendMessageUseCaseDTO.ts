import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';
import { MessageVisibility } from '../../../entities';

export interface SendMessageDTO {
  ticketId: string;
  body?: string;
  type?: string;
  visibility?: MessageVisibility;
  tempMessageId?: string | null;
  replyToMessageId?: string | null;
  forwardedFromMessageId?: string | null;
  ptt?: boolean;
  seconds?: number;
  width?: number;
  height?: number;
  skipSignature?: boolean;
}

const uuid = Joi.string().uuid();

export const sendMessageSchema = {
  [Segments.BODY]: Joi.object({
    ticketId: uuid.required(),
    body: Joi.string().max(10_000).allow('', null).default(''),
    type: Joi.string().max(40),
    visibility: Joi.string().valid('public', 'internal').default('public'),
    tempMessageId: Joi.string().trim().max(160).allow('', null),
    replyToMessageId: uuid.allow('', null),
    forwardedFromMessageId: uuid.allow('', null),
    ptt: Joi.boolean().default(false),
    seconds: Joi.number().min(0).max(3600),
    width: Joi.number().integer().min(1).max(20_000),
    height: Joi.number().integer().min(1).max(20_000),
    skipSignature: Joi.boolean().default(false),
  }).required(),
};
