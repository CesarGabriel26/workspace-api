import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface GetTicketUseCaseDTO {
  ticketId: string;
}

export const getTicketSchema = {
  [Segments.PARAMS]: Joi.object({
    ticketId: Joi.string().guid({ version: ['uuidv4', 'uuidv5'] }).required(),
  }).required(),
};
