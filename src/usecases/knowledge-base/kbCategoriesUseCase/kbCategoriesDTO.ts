import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface CreateKbCategoryDTO {
  name: string;
  description?: string;
  order?: number;
}

export interface UpdateKbCategoryDTO {
  name?: string;
  description?: string;
  order?: number;
}

export const createKbCategorySchema = {
  [Segments.BODY]: Joi.object({
    name: Joi.string().trim().min(1).max(120).required(),
    description: Joi.string().trim().allow('').max(500).default(''),
    order: Joi.number().integer().min(-9999).max(99999).default(0),
  }).required(),
};

export const updateKbCategorySchema = {
  [Segments.PARAMS]: Joi.object({
    id: Joi.string().uuid().required(),
  }).required(),
  [Segments.BODY]: Joi.object({
    name: Joi.string().trim().min(1).max(120),
    description: Joi.string().trim().allow('').max(500),
    order: Joi.number().integer().min(-9999).max(99999),
  })
    .min(1)
    .required(),
};

export const kbCategoryIdSchema = {
  [Segments.PARAMS]: Joi.object({
    id: Joi.string().uuid().required(),
  }).required(),
};
