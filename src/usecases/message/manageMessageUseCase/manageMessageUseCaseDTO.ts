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

export interface EditMessageDTO {
  body: string;
}

export interface SearchMessagesDTO {
  q: string;
  ticketId?: string;
  clientId?: string;
  companyId?: string;
  channelId?: string;
  page: number;
  pageSize: number;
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

export const editMessageSchema = {
  [Segments.PARAMS]: Joi.object({
    messageId: uuid.required(),
  }).required(),
  [Segments.BODY]: Joi.object({
    body: Joi.string().trim().min(1).max(10_000).required(),
  }).required(),
};

export const messageIdParamSchema = {
  [Segments.PARAMS]: Joi.object({
    messageId: uuid.required(),
  }).required(),
};

export const searchMessagesSchema = {
  [Segments.QUERY]: Joi.object({
    q: Joi.string().trim().min(1).max(200).required(),
    ticketId: uuid,
    clientId: uuid,
    companyId: uuid,
    channelId: uuid,
    page: Joi.number().integer().min(1).default(1),
    pageSize: Joi.number().integer().min(1).max(100).default(25),
  }).required(),
};
