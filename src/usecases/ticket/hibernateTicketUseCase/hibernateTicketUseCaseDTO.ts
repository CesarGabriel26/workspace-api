import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface HibernateTicketDTO {
  isHibernated: boolean;
}

export const hibernateTicketSchema = {
  [Segments.PARAMS]: Joi.object({ ticketId: Joi.string().uuid().required() }).required(),
  [Segments.BODY]: Joi.object({
    isHibernated: Joi.boolean().required(),
  }).required(),
};
