import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';

export interface ListTasksUseCaseDTO {
  status?: 'Novo' | 'Ciência' | 'Agendado' | 'Vencido' | 'Cancelado' | 'Concluído';
  assignedToId?: string;
  createdById?: string;
  companyId?: string;
  ticketId?: string;
  clientId?: string;
  isInternal?: boolean;
  watchedOnly?: boolean;
  page: number;
  pageSize: number;
}

const uuid = Joi.string().guid({ version: ['uuidv4', 'uuidv5'] });

export const listTasksSchema = {
  [Segments.QUERY]: Joi.object({
    status: Joi.string().valid('Novo', 'Ciência', 'Agendado', 'Vencido', 'Cancelado', 'Concluído'),
    assignedToId: uuid,
    createdById: uuid,
    companyId: uuid,
    ticketId: uuid,
    clientId: uuid,
    isInternal: Joi.boolean(),
    watchedOnly: Joi.boolean(),
    page: Joi.number().integer().min(1).default(1),
    pageSize: Joi.number().integer().min(1).max(100).default(30),
  }).required(),
};
