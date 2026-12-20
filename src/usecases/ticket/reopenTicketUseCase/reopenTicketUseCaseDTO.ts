import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export const reopenTicketSchema = {
  [Segments.PARAMS]: Joi.object({
    ticketId: Joi.string().uuid().required(),
  }).required(),
};
