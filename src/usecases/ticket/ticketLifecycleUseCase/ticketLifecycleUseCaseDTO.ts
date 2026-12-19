import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';
import { TicketResolutionStatus } from '../../../entities';

const uuid = Joi.string().uuid();

export interface FindOrOpenTicketDTO {
  clientId: string;
  channelId: string;
  departmentId: string;
  companyId?: string | null;
}

export interface AcceptTicketDTO {
  departmentId?: string;
}

export interface CloseTicketDTO {
  closeReason: string;
  closeActivity: string;
  resolutionStatus: TicketResolutionStatus;
  obs?: string | null;
  sendClosureMessage?: boolean;
}

export interface TransferTicketDTO {
  departmentId?: string;
  targetUserId?: string;
  notes?: string | null;
}

export interface HibernateTicketDTO {
  isHibernated: boolean;
}

export interface MarkUnreadTicketDTO {
  unreadCount: number;
}

export interface UpdateTicketCompanyDTO {
  companyId: string | null;
  linkToClient?: boolean;
}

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

export interface CreateTaskFromTicketDTO {
  title: string;
  description?: string;
  assignedToId: string;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  isInternal?: boolean;
}

export const ticketIdParamSchema = {
  [Segments.PARAMS]: Joi.object({
    ticketId: uuid.required(),
  }).required(),
};

export const clientIdHistoryParamSchema = {
  [Segments.PARAMS]: Joi.object({
    clientId: uuid.required(),
  }).required(),
  [Segments.QUERY]: Joi.object({
    status: Joi.string().max(100),
    channelId: uuid,
    page: Joi.number().integer().min(1).default(1),
    pageSize: Joi.number().integer().min(1).max(100).default(20),
  }),
};

export const findOrOpenTicketSchema = {
  [Segments.BODY]: Joi.object({
    clientId: uuid.required(),
    channelId: uuid.required(),
    departmentId: uuid.required(),
    companyId: uuid.allow(null),
  }).required(),
};

export const acceptTicketSchema = {
  [Segments.PARAMS]: Joi.object({ ticketId: uuid.required() }).required(),
  [Segments.BODY]: Joi.object({
    departmentId: uuid,
  }).default({}),
};

export const closeTicketSchema = {
  [Segments.PARAMS]: Joi.object({ ticketId: uuid.required() }).required(),
  [Segments.BODY]: Joi.object({
    closeReason: Joi.string().trim().min(1).max(255).required(),
    closeActivity: Joi.string().trim().min(1).max(255).required(),
    resolutionStatus: Joi.string().valid('resolvido', 'nao_resolvido', 'em_andamento').required(),
    obs: Joi.string().max(5000).allow('', null),
    sendClosureMessage: Joi.boolean().default(true),
  }).required(),
};

export const transferTicketSchema = {
  [Segments.PARAMS]: Joi.object({ ticketId: uuid.required() }).required(),
  [Segments.BODY]: Joi.object({
    departmentId: uuid,
    targetUserId: uuid,
    notes: Joi.string().trim().max(2000).allow('', null),
  })
    .or('departmentId', 'targetUserId')
    .required(),
};

export const hibernateTicketSchema = {
  [Segments.PARAMS]: Joi.object({ ticketId: uuid.required() }).required(),
  [Segments.BODY]: Joi.object({
    isHibernated: Joi.boolean().required(),
  }).required(),
};

export const markUnreadTicketSchema = {
  [Segments.PARAMS]: Joi.object({ ticketId: uuid.required() }).required(),
  [Segments.BODY]: Joi.object({
    unreadCount: Joi.number().integer().min(0).default(1),
  }).default({ unreadCount: 1 }),
};

export const updateTicketCompanySchema = {
  [Segments.PARAMS]: Joi.object({ ticketId: uuid.required() }).required(),
  [Segments.BODY]: Joi.object({
    companyId: uuid.allow(null).required(),
    linkToClient: Joi.boolean().default(true),
  }).required(),
};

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

export const createTaskFromTicketSchema = {
  [Segments.PARAMS]: Joi.object({ ticketId: uuid.required() }).required(),
  [Segments.BODY]: Joi.object({
    title: Joi.string().trim().min(1).max(255).required(),
    description: Joi.string().max(10000).allow('', null).default(''),
    assignedToId: uuid.required(),
    scheduledDate: Joi.string().isoDate().allow('', null),
    scheduledTime: Joi.string().trim().max(20).allow('', null),
    isInternal: Joi.boolean().default(false),
  }).required(),
};
