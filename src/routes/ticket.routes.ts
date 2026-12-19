import { Router } from 'express';
import requestValidator from '../middleware/request-validator.middleware';
import { authMiddleware } from '../middleware/auth.middleware';
import createTicketController, { createTicketSchema } from '../usecases/ticket/createTicketUseCase';
import listTicketsController, { listTicketsSchema } from '../usecases/ticket/listTicketsUseCase';
import getTicketController, { getTicketSchema } from '../usecases/ticket/getTicketUseCase';
import setTicketLabelsController, { setTicketLabelsSchema } from '../usecases/ticket/setTicketLabelsUseCase';
import ticketLifecycleController, {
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
} from '../usecases/ticket/ticketLifecycleUseCase';

const router = Router();

router.get('/', authMiddleware, requestValidator(listTicketsSchema), listTicketsController.handle);
router.get(
  '/closed',
  authMiddleware,
  requestValidator(listClosedTicketsSchema),
  ticketLifecycleController.listClosed,
);
router.get(
  '/client/:clientId/history',
  authMiddleware,
  requestValidator(clientIdHistoryParamSchema),
  ticketLifecycleController.listClientHistory,
);
router.post(
  '/find-or-open',
  authMiddleware,
  requestValidator(findOrOpenTicketSchema),
  ticketLifecycleController.findOrOpen,
);
router.post('/', authMiddleware, requestValidator(createTicketSchema), createTicketController.handle);

router.get('/:ticketId', authMiddleware, requestValidator(getTicketSchema), getTicketController.handle);
router.put(
  '/:ticketId/labels',
  authMiddleware,
  requestValidator(setTicketLabelsSchema),
  setTicketLabelsController.handle,
);
router.post(
  '/:ticketId/accept',
  authMiddleware,
  requestValidator(acceptTicketSchema),
  ticketLifecycleController.accept,
);
router.post(
  '/:ticketId/close',
  authMiddleware,
  requestValidator(closeTicketSchema),
  ticketLifecycleController.close,
);
router.post(
  '/:ticketId/reopen',
  authMiddleware,
  requestValidator(ticketIdParamSchema),
  ticketLifecycleController.reopen,
);
router.post(
  '/:ticketId/transfer',
  authMiddleware,
  requestValidator(transferTicketSchema),
  ticketLifecycleController.transfer,
);
router.post(
  '/:ticketId/hibernate',
  authMiddleware,
  requestValidator(hibernateTicketSchema),
  ticketLifecycleController.hibernate,
);
router.post(
  '/:ticketId/read',
  authMiddleware,
  requestValidator(ticketIdParamSchema),
  ticketLifecycleController.markRead,
);
router.post(
  '/:ticketId/unread',
  authMiddleware,
  requestValidator(markUnreadTicketSchema),
  ticketLifecycleController.markUnread,
);
router.patch(
  '/:ticketId/company',
  authMiddleware,
  requestValidator(updateTicketCompanySchema),
  ticketLifecycleController.updateCompany,
);
router.post(
  '/:ticketId/tasks',
  authMiddleware,
  requestValidator(createTaskFromTicketSchema),
  ticketLifecycleController.createTask,
);

export default router;
