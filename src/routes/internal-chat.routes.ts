import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.middleware';
import requestValidator from '../middleware/request-validator.middleware';
import { mediaUploadMiddleware } from '../utils/media.util';
import listInternalChatsController from '../usecases/internal-chat/listInternalChatsUseCase';
import startDirectChatController, {
  startDirectChatSchema,
} from '../usecases/internal-chat/startDirectChatUseCase';
import createInternalGroupController, {
  createInternalGroupSchema,
} from '../usecases/internal-chat/createInternalGroupUseCase';
import updateInternalGroupController, {
  updateInternalGroupSchema,
} from '../usecases/internal-chat/updateInternalGroupUseCase';
import listInternalMessagesController, {
  listInternalMessagesSchema,
} from '../usecases/internal-chat/listInternalMessagesUseCase';
import sendInternalMessageController, {
  sendInternalMessageSchema,
} from '../usecases/internal-chat/sendInternalMessageUseCase';
import editInternalMessageController, {
  editInternalMessageSchema,
} from '../usecases/internal-chat/editInternalMessageUseCase';
import deleteInternalMessageController, {
  deleteInternalMessageSchema,
} from '../usecases/internal-chat/deleteInternalMessageUseCase';
import markInternalChatReadController, {
  markInternalChatReadSchema,
} from '../usecases/internal-chat/markInternalChatReadUseCase';
import getInternalMessageMediaController, {
  getInternalMessageMediaSchema,
} from '../usecases/internal-chat/getInternalMessageMediaUseCase';
import searchInternalMessagesController, {
  searchInternalMessagesSchema,
} from '../usecases/internal-chat/searchInternalMessagesUseCase';

const router = Router();
router.use(authMiddleware);

router.get('/chats', listInternalChatsController.handle);
router.get(
  '/messages/search',
  requestValidator(searchInternalMessagesSchema),
  searchInternalMessagesController.handle,
);
router.post('/direct', requestValidator(startDirectChatSchema), startDirectChatController.handle);
router.post('/groups', requestValidator(createInternalGroupSchema), createInternalGroupController.handle);
router.patch('/groups/:chatId', requestValidator(updateInternalGroupSchema), updateInternalGroupController.handle);

router.get(
  '/chats/:chatId/messages',
  requestValidator(listInternalMessagesSchema),
  listInternalMessagesController.handle,
);
router.post(
  '/chats/:chatId/messages',
  mediaUploadMiddleware.single('file'),
  requestValidator(sendInternalMessageSchema),
  sendInternalMessageController.handle,
);
router.post(
  '/chats/:chatId/read',
  requestValidator(markInternalChatReadSchema),
  markInternalChatReadController.handle,
);

router.patch(
  '/messages/:messageId',
  requestValidator(editInternalMessageSchema),
  editInternalMessageController.handle,
);
router.delete(
  '/messages/:messageId',
  requestValidator(deleteInternalMessageSchema),
  deleteInternalMessageController.handle,
);
router.get(
  '/messages/:messageId/media',
  requestValidator(getInternalMessageMediaSchema),
  getInternalMessageMediaController.handle,
);

export default router;
