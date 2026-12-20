import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';
import { TicketResolutionStatus } from '../../../entities';

const uuid = Joi.string().uuid();

export interface ListClosedTicketsDTO {
  startDate?: string;
  endDate?: string;
  departmentId?: string;
  companyId?: string;
  channelId?: string;
  resolutionStatus?: TicketResolutionStatus;
  page: number;
  pageSize: number;
}

export const listClosedTicketsSchema = {
  [Segments.QUERY]: Joi.object({
    startDate: Joi.string().isoDate(),
    endDate: Joi.string().isoDate(),
    departmentId: uuid,
    companyId: uuid,
    channelId: uuid,
    resolutionStatus: Joi.string().valid('resolvido', 'nao_resolvido', 'em_andamento'),
    page: Joi.number().integer().min(1).default(1),
    pageSize: Joi.number().integer().min(1).max(100).default(30),
  }),
};
