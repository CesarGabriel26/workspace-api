import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';
import { TicketResolutionStatus } from '../../../entities';

export interface CloseTicketDTO {
  closeReason: string;
  closeActivity: string;
  resolutionStatus: TicketResolutionStatus;
  obs?: string | null;
  sendClosureMessage?: boolean;
}

export const closeTicketSchema = {
  [Segments.PARAMS]: Joi.object({ ticketId: Joi.string().uuid().required() }).required(),
  [Segments.BODY]: Joi.object({
    closeReason: Joi.string().trim().min(1).max(255).required(),
    closeActivity: Joi.string().trim().min(1).max(255).required(),
    resolutionStatus: Joi.string().valid('resolvido', 'nao_resolvido', 'em_andamento').required(),
    obs: Joi.string().max(5000).allow('', null),
    sendClosureMessage: Joi.boolean().default(true),
  }).required(),
};
