import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface CreateLabelUseCaseDTO {
  name: string;
  color?: string;
}

export const createLabelSchema = {
  [Segments.BODY]: Joi.object({
    name: Joi.string().trim().min(1).max(100).required(),
    color: Joi.string().pattern(/^#[0-9A-Fa-f]{6}$/).default('#3B82F6'),
  }).required(),
};
