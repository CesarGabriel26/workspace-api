import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

const uuid = Joi.string().uuid();

export interface AcceptTicketDTO {
  departmentId?: string;
}

export const acceptTicketSchema = {
  [Segments.PARAMS]: Joi.object({ ticketId: uuid.required() }).required(),
  [Segments.BODY]: Joi.object({
    departmentId: uuid,
  }).default({}),
};
