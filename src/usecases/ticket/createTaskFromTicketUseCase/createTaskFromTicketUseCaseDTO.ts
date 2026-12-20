import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

const uuid = Joi.string().uuid();

export interface CreateTaskFromTicketDTO {
  title: string;
  description?: string;
  assignedToId: string;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  isInternal?: boolean;
}

export const createTaskFromTicketSchema = {
  [Segments.PARAMS]: Joi.object({ ticketId: uuid.required() }).required(),
  [Segments.BODY]: Joi.object({
    title: Joi.string().trim().min(1).max(255).required(),
    description: Joi.string().max(10000).allow('', null).default(''),
    assignedToId: uuid.required(),
    scheduledDate: Joi.string().isoDate().allow('', null),
    scheduledTime: Joi.string().trim().max(20).allow('', null),
    isInternal: Joi.boolean().default(false),
  }).required(),
};
