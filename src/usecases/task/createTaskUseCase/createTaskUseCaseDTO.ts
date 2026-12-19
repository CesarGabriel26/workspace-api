import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface CreateTaskUseCaseDTO {
  title: string;
  description?: string;
  assignedToId: string;
  companyId?: string;
  ticketId?: string;
  clientId?: string;
  isInternal: boolean;
  scheduledDate?: string | Date;
  scheduledTime?: string;
}

const uuid = Joi.string().guid({ version: ['uuidv4', 'uuidv5'] });

export const createTaskSchema = {
  [Segments.BODY]: Joi.object({
    title: Joi.string().trim().min(1).max(255).required(),
    description: Joi.string().allow('').max(10000).default(''),
    assignedToId: uuid.required(),
    companyId: uuid,
    ticketId: uuid,
    clientId: uuid,
    isInternal: Joi.boolean().default(false),
    scheduledDate: Joi.date().iso().allow(null),
    scheduledTime: Joi.string().pattern(/^([01]\d|2[0-3]):[0-5]\d$/).allow(null),
  }).required(),
};
