import { Router } from 'express';
import requestValidator from '../middleware/request-validator.middleware';
import { authMiddleware } from '../middleware/auth.middleware';
import { mediaUploadMiddleware } from '../utils/media.util';
import listTicketMessagesController, {
  listTicketMessagesSchema,
} from '../usecases/message/listTicketMessagesUseCase';
import manageMessageController, {
  sendMessageSchema,
  editMessageSchema,
  messageIdParamSchema,
  searchMessagesSchema,
} from '../usecases/message/manageMessageUseCase';

const router = Router();

router.get(
  '/search',
  authMiddleware,
  requestValidator(searchMessagesSchema),
  manageMessageController.search,
);
router.get(
  '/tickets/:ticketId',
  authMiddleware,
  requestValidator(listTicketMessagesSchema),
  listTicketMessagesController.handle,
);
router.post(
  '/send',
  authMiddleware,
  mediaUploadMiddleware.single('file'),
  requestValidator(sendMessageSchema),
  manageMessageController.send,
);
router.patch(
  '/:messageId',
  authMiddleware,
  requestValidator(editMessageSchema),
  manageMessageController.edit,
);
router.delete(
  '/:messageId',
  authMiddleware,
  requestValidator(messageIdParamSchema),
  manageMessageController.remove,
);
router.get(
  '/:messageId/media',
  authMiddleware,
  requestValidator(messageIdParamSchema),
  manageMessageController.getMedia,
);

export default router;
