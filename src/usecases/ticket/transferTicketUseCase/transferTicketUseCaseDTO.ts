import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

const uuid = Joi.string().uuid();

export interface TransferTicketDTO {
  departmentId?: string;
  targetUserId?: string;
  notes?: string | null;
}

export const transferTicketSchema = {
  [Segments.PARAMS]: Joi.object({ ticketId: uuid.required() }).required(),
  [Segments.BODY]: Joi.object({
    departmentId: uuid,
    targetUserId: uuid,
    notes: Joi.string().trim().max(2000).allow('', null),
  })
    .or('departmentId', 'targetUserId')
    .required(),
};
