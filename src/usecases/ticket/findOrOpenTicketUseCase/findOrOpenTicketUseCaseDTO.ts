import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

const uuid = Joi.string().uuid();

export interface FindOrOpenTicketDTO {
  clientId: string;
  channelId: string;
  departmentId: string;
  companyId?: string | null;
}

export const findOrOpenTicketSchema = {
  [Segments.BODY]: Joi.object({
    clientId: uuid.required(),
    channelId: uuid.required(),
    departmentId: uuid.required(),
    companyId: uuid.allow(null),
  }).required(),
};
