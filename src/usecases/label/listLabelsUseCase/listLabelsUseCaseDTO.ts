import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface ListLabelsUseCaseDTO {
  ticketId?: string;
}

export const listLabelsSchema = {
  [Segments.QUERY]: Joi.object({
    ticketId: Joi.string().guid({ version: ['uuidv4', 'uuidv5'] }),
  }).required(),
};
