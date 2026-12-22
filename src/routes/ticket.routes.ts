import { Router } from 'express';
import requestValidator from '../middleware/request-validator.middleware';
import { AuthenticatedRequest, authMiddleware } from '../middleware/auth.middleware';
import DevRequestUseCase from '../usecases/dev-workflow/devRequestUseCase';
import TicketWorkContextUseCase from '../usecases/dev-workflow/ticketWorkContextUseCase';
import createTicketController, { createTicketSchema } from '../usecases/ticket/createTicketUseCase';
import listTicketsController, { listTicketsSchema } from '../usecases/ticket/listTicketsUseCase';
import getTicketController, { getTicketSchema } from '../usecases/ticket/getTicketUseCase';
import setTicketLabelsController, { setTicketLabelsSchema } from '../usecases/ticket/setTicketLabelsUseCase';
import listClosedTicketsController, {
  listClosedTicketsSchema,
} from '../usecases/ticket/listClosedTicketsUseCase';
import listClientHistoryController, {
  listClientHistorySchema,
} from '../usecases/ticket/listClientHistoryUseCase';
import findOrOpenTicketController, {
  findOrOpenTicketSchema,
} from '../usecases/ticket/findOrOpenTicketUseCase';
import acceptTicketController, { acceptTicketSchema } from '../usecases/ticket/acceptTicketUseCase';
import closeTicketController, { closeTicketSchema } from '../usecases/ticket/closeTicketUseCase';
import reopenTicketController, { reopenTicketSchema } from '../usecases/ticket/reopenTicketUseCase';
import transferTicketController, { transferTicketSchema } from '../usecases/ticket/transferTicketUseCase';
import hibernateTicketController, { hibernateTicketSchema } from '../usecases/ticket/hibernateTicketUseCase';
import markTicketReadController, { markTicketReadSchema } from '../usecases/ticket/markTicketReadUseCase';
import markTicketUnreadController, {
  markTicketUnreadSchema,
} from '../usecases/ticket/markTicketUnreadUseCase';
import updateTicketCompanyController, {
  updateTicketCompanySchema,
} from '../usecases/ticket/updateTicketCompanyUseCase';
import createTaskFromTicketController, {
  createTaskFromTicketSchema,
} from '../usecases/ticket/createTaskFromTicketUseCase';

const router = Router();

router.get('/', authMiddleware, requestValidator(listTicketsSchema), listTicketsController.handle);
router.get(
  '/closed',
  authMiddleware,
  requestValidator(listClosedTicketsSchema),
  listClosedTicketsController.handle,
);
router.get(
  '/client/:clientId/history',
  authMiddleware,
  requestValidator(listClientHistorySchema),
  listClientHistoryController.handle,
);
router.post(
  '/find-or-open',
  authMiddleware,
  requestValidator(findOrOpenTicketSchema),
  findOrOpenTicketController.handle,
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
  acceptTicketController.handle,
);
router.post(
  '/:ticketId/close',
  authMiddleware,
  requestValidator(closeTicketSchema),
  closeTicketController.handle,
);
router.post(
  '/:ticketId/reopen',
  authMiddleware,
  requestValidator(reopenTicketSchema),
  reopenTicketController.handle,
);
router.post(
  '/:ticketId/transfer',
  authMiddleware,
  requestValidator(transferTicketSchema),
  transferTicketController.handle,
);
router.post(
  '/:ticketId/hibernate',
  authMiddleware,
  requestValidator(hibernateTicketSchema),
  hibernateTicketController.handle,
);
router.post(
  '/:ticketId/read',
  authMiddleware,
  requestValidator(markTicketReadSchema),
  markTicketReadController.handle,
);
router.post(
  '/:ticketId/unread',
  authMiddleware,
  requestValidator(markTicketUnreadSchema),
  markTicketUnreadController.handle,
);
router.patch(
  '/:ticketId/company',
  authMiddleware,
  requestValidator(updateTicketCompanySchema),
  updateTicketCompanyController.handle,
);
router.post(
  '/:ticketId/tasks',
  authMiddleware,
  requestValidator(createTaskFromTicketSchema),
  createTaskFromTicketController.handle,
);

const devRequestUseCase = new DevRequestUseCase();
const ticketWorkContextUseCase = new TicketWorkContextUseCase();

router.post('/:ticketId/dev-requests', authMiddleware, async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await devRequestUseCase.create(
      { ...(req.body || {}), ticketId: String(req.params.ticketId) },
      { userId: req.auth!.userId, username: req.auth!.username },
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/:ticketId/work-context', authMiddleware, async (req, res, next) => {
  try {
    const result = await ticketWorkContextUseCase.execute(String(req.params.ticketId));
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
