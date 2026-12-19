import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';
import { ChannelType } from '../../../entities';

export type TicketListScope = 'all' | 'team' | 'mine';

export interface ListTicketsUseCaseDTO {
  status?: string;
  scope: TicketListScope;
  channelId?: string;
  channelType?: ChannelType;
  clientId?: string;
  companyId?: string;
  departmentId?: string;
  assignedToId?: string;
  updatedSince?: string;
  search?: string;
  includePreview: boolean;
  visibleToUserId: string;
  visibleDepartment: string;
  visibleDepartmentId?: string | null;
  page: number;
  pageSize: number;
}

const uuid = Joi.string().uuid();

export const listTicketsSchema = {
  [Segments.QUERY]: Joi.object({
    status: Joi.string().max(200),
    scope: Joi.string().valid('all', 'team', 'mine').default('all'),
    channelId: uuid,
    channelType: Joi.string().valid('whatsapp', 'webchat', 'email', 'other'),
    clientId: uuid,
    companyId: uuid,
    departmentId: uuid,
    assignedToId: uuid,
    updatedSince: Joi.string().isoDate(),
    search: Joi.string().trim().max(120).allow(''),
    includePreview: Joi.boolean().default(true),
    page: Joi.number().integer().min(1).default(1),
    pageSize: Joi.number().integer().min(1).max(100).default(30),
  }).required(),
};
