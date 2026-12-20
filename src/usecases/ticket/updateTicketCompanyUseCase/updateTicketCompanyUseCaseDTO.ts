import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

const uuid = Joi.string().uuid();

export interface UpdateTicketCompanyDTO {
  companyId: string | null;
  linkToClient?: boolean;
}

export const updateTicketCompanySchema = {
  [Segments.PARAMS]: Joi.object({ ticketId: uuid.required() }).required(),
  [Segments.BODY]: Joi.object({
    companyId: uuid.allow(null).required(),
    linkToClient: Joi.boolean().default(true),
  }).required(),
};
