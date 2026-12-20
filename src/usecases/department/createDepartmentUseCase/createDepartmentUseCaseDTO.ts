import Joi from 'joi';
import { RequestValidatorSchema, Segments } from '../../../middleware/request-validator.middleware';

export interface CreateDepartmentDTO {
  name: string;
  slug?: string;
  color?: string;
  isServiceable?: boolean;
  isActive?: boolean;
}

const colorSchema = Joi.string()
  .trim()
  .max(40)
  .pattern(/^(#[0-9a-fA-F]{3,8}|(rgb|rgba|hsl|hsla)\([^)]+\))$/);

export const createDepartmentSchema: Partial<RequestValidatorSchema> = {
  [Segments.BODY]: Joi.object({
    name: Joi.string().trim().min(2).max(100).required(),
    slug: Joi.string()
      .trim()
      .lowercase()
      .max(60)
      .pattern(/^[a-z0-9-]+$/)
      .optional(),
    color: colorSchema.default('#64748b'),
    isServiceable: Joi.boolean().default(true),
    isActive: Joi.boolean().default(true),
  }),
};
