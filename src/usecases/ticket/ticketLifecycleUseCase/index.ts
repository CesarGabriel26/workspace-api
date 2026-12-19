import TicketLifecycleController from './ticketLifecycleController';
import {
  ticketIdParamSchema,
  clientIdHistoryParamSchema,
  findOrOpenTicketSchema,
  acceptTicketSchema,
  closeTicketSchema,
  transferTicketSchema,
  hibernateTicketSchema,
  markUnreadTicketSchema,
  updateTicketCompanySchema,
  listClosedTicketsSchema,
  createTaskFromTicketSchema,
} from './ticketLifecycleUseCaseDTO';

export default new TicketLifecycleController();
export {
  ticketIdParamSchema,
  clientIdHistoryParamSchema,
  findOrOpenTicketSchema,
  acceptTicketSchema,
  closeTicketSchema,
  transferTicketSchema,
  hibernateTicketSchema,
  markUnreadTicketSchema,
  updateTicketCompanySchema,
  listClosedTicketsSchema,
  createTaskFromTicketSchema,
};
