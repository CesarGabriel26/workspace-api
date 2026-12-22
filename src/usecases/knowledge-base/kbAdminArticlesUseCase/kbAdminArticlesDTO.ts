import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';
import { KB_STATUSES, KB_VISIBILITIES, KbArticleStatus, KbVisibility } from '../../../entities';

export interface ListKbAdminArticlesDTO {
  q?: string;
  category?: string;
  visibility?: KbVisibility | '';
  status?: KbArticleStatus | '';
  allRevisions?: boolean;
  todas?: boolean;
}

export interface SaveKbArticleDTO {
  title?: string;
  summary?: string;
  contentHtml?: string;
  tags?: string[] | string;
  categoryId?: string;
  visibility?: KbVisibility;
  allowedDepartmentIds?: string[];
  allowedUserIds?: string[];
  attachmentUrl?: string;
  changeNote?: string;
}

export interface UpdateKbPermissionsDTO {
  visibility: KbVisibility;
  allowedDepartmentIds?: string[];
  allowedUserIds?: string[];
}

export interface RevokeKbArticleDTO {
  reason?: string;
  motivo?: string;
}

export const listKbAdminArticlesSchema = {
  [Segments.QUERY]: Joi.object({
    q: Joi.string().trim().allow('').max(200).default(''),
    category: Joi.string().uuid().allow('').default(''),
    visibility: Joi.string().valid(...KB_VISIBILITIES, '').default(''),
    status: Joi.string().valid(...KB_STATUSES, '').default(''),
    allRevisions: Joi.boolean().truthy('1', 'true').falsy('0', 'false', '').default(false),
    todas: Joi.boolean().truthy('1', 'true').falsy('0', 'false', '').default(false),
  }),
};

export const kbArticleIdSchema = {
  [Segments.PARAMS]: Joi.object({
    id: Joi.string().uuid().required(),
  }).required(),
};

export const createKbArticleSchema = {
  [Segments.BODY]: Joi.object({
    title: Joi.string().trim().min(1).max(255).required(),
    summary: Joi.string().trim().allow('').max(1000).default(''),
    contentHtml: Joi.string().allow('').max(15_000_000).default(''),
    tags: Joi.alternatives().try(Joi.array().items(Joi.string().trim().max(80)), Joi.string().allow('')).default([]),
    categoryId: Joi.string().uuid().required(),
    visibility: Joi.string().valid(...KB_VISIBILITIES).default('publico'),
    allowedDepartmentIds: Joi.array().items(Joi.string().uuid()).default([]),
    allowedUserIds: Joi.array().items(Joi.string().uuid()).default([]),
    attachmentUrl: Joi.string().trim().allow('').max(2000).default(''),
    changeNote: Joi.string().trim().allow('').max(500).default(''),
  }).required(),
};

export const updateKbArticleSchema = {
  [Segments.PARAMS]: Joi.object({
    id: Joi.string().uuid().required(),
  }).required(),
  [Segments.BODY]: Joi.object({
    title: Joi.string().trim().min(1).max(255),
    summary: Joi.string().trim().allow('').max(1000),
    contentHtml: Joi.string().allow('').max(15_000_000),
    tags: Joi.alternatives().try(Joi.array().items(Joi.string().trim().max(80)), Joi.string().allow('')),
    categoryId: Joi.string().uuid(),
    attachmentUrl: Joi.string().trim().allow('').max(2000),
    changeNote: Joi.string().trim().allow('').max(500),
  })
    .min(1)
    .required(),
};

export const updateKbPermissionsSchema = {
  [Segments.PARAMS]: Joi.object({
    id: Joi.string().uuid().required(),
  }).required(),
  [Segments.BODY]: Joi.object({
    visibility: Joi.string().valid(...KB_VISIBILITIES).required(),
    allowedDepartmentIds: Joi.array().items(Joi.string().uuid()).default([]),
    allowedUserIds: Joi.array().items(Joi.string().uuid()).default([]),
  }).required(),
};

export const revokeKbArticleSchema = {
  [Segments.PARAMS]: Joi.object({
    id: Joi.string().uuid().required(),
  }).required(),
  [Segments.BODY]: Joi.object({
    reason: Joi.string().trim().min(1).max(1000),
    motivo: Joi.string().trim().min(1).max(1000),
  })
    .or('reason', 'motivo')
    .required(),
};
