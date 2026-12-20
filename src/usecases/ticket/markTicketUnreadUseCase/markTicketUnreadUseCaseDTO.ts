import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface MarkTicketUnreadDTO {
  unreadCount: number;
}

export const markTicketUnreadSchema = {
  [Segments.PARAMS]: Joi.object({ ticketId: Joi.string().uuid().required() }).required(),
  [Segments.BODY]: Joi.object({
    unreadCount: Joi.number().integer().min(0).default(1),
  }).default({ unreadCount: 1 }),
};
