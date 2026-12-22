import { Router } from 'express';
import requestValidator from '../middleware/request-validator.middleware';
import { authMiddleware } from '../middleware/auth.middleware';
import { mediaUploadMiddleware } from '../utils/media.util';
import listTicketMessagesController, {
  listTicketMessagesSchema,
} from '../usecases/message/listTicketMessagesUseCase';
import sendMessageController, {
  sendMessageSchema,
} from '../usecases/message/sendMessageUseCase';
import editMessageController, {
  editMessageSchema,
} from '../usecases/message/editMessageUseCase';
import deleteMessageController, {
  deleteMessageSchema,
} from '../usecases/message/deleteMessageUseCase';
import searchMessagesController, {
  searchMessagesSchema,
} from '../usecases/message/searchMessagesUseCase';
import getMessageMediaController, {
  getMessageMediaSchema,
} from '../usecases/message/getMessageMediaUseCase';
import analyzeMessageMediaController from '../usecases/message/analyzeMessageMediaUseCase';

const router = Router();

router.get(
  '/search',
  authMiddleware,
  requestValidator(searchMessagesSchema),
  searchMessagesController.handle,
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
  sendMessageController.handle,
);
router.patch(
  '/:messageId',
  authMiddleware,
  requestValidator(editMessageSchema),
  editMessageController.handle,
);
router.delete(
  '/:messageId',
  authMiddleware,
  requestValidator(deleteMessageSchema),
  deleteMessageController.handle,
);
router.get(
  '/:messageId/media',
  authMiddleware,
  requestValidator(getMessageMediaSchema),
  getMessageMediaController.handle,
);
router.post('/:messageId/transcribe', authMiddleware, analyzeMessageMediaController.transcribe);
router.post('/:messageId/analyze', authMiddleware, analyzeMessageMediaController.analyzeImage);

export default router;
