import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export const kbMediaIdSchema = {
  [Segments.PARAMS]: Joi.object({
    mediaId: Joi.string().uuid().required(),
  }).required(),
};

export const kbAttachmentIdSchema = {
  [Segments.PARAMS]: Joi.object({
    attachmentId: Joi.string().uuid().required(),
  }).required(),
};

export const kbArticleAttachmentParamsSchema = {
  [Segments.PARAMS]: Joi.object({
    id: Joi.string().uuid().required(),
    attachmentId: Joi.string().uuid().required(),
  }).required(),
};
