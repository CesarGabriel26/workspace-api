import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface ListUsersUseCaseDTO {
  departmentId?: string;
  department?: string;
  whatsappEnabled?: boolean;
  excludeCurrentUser?: boolean;
  includeInactive?: boolean;
  onlineOnly?: boolean;
}

export const listUsersSchema = {
  [Segments.QUERY]: Joi.object({
    departmentId: Joi.string().uuid(),
    department: Joi.string().trim().max(60),
    whatsappEnabled: Joi.boolean(),
    excludeCurrentUser: Joi.boolean().default(false),
    includeInactive: Joi.boolean().default(false),
    onlineOnly: Joi.boolean().default(false),
  }),
};
