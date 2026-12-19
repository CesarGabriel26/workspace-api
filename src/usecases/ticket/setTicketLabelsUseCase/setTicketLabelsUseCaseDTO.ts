import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface SetTicketLabelsUseCaseDTO {
  ticketId: string;
  labelIds: string[];
}

const uuid = Joi.string().guid({ version: ['uuidv4', 'uuidv5'] });

export const setTicketLabelsSchema = {
  [Segments.PARAMS]: Joi.object({ ticketId: uuid.required() }).required(),
  [Segments.BODY]: Joi.object({
    labelIds: Joi.array().items(uuid).unique().max(50).required(),
  }).required(),
};
