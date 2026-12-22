import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.middleware';
import requestValidator from '../middleware/request-validator.middleware';
import summarizeConversationController, {
  summarizeConversationSchema,
} from '../usecases/ai/summarizeConversationUseCase';
import { ManageAiChatController } from '../usecases/ai/manageAiChatUseCase/manageAiChatController';
import { sendAiChatMessageSchema } from '../usecases/ai/manageAiChatUseCase/manageAiChatUseCaseDTO';
import ReleaseNotesAiUseCase from '../usecases/releases/releaseNotesAiUseCase';
import suggestKbArticlesController from '../usecases/ai/suggestKbArticlesUseCase';

const router = Router();
const chatController = new ManageAiChatController();
const releaseNotesAi = new ReleaseNotesAiUseCase();
router.use(authMiddleware);

router.get('/chat/history', chatController.history.bind(chatController));
router.post('/chat', requestValidator(sendAiChatMessageSchema), chatController.send.bind(chatController));
router.delete('/chat/history', chatController.clear.bind(chatController));

router.post(
  '/summarize-conversation',
  requestValidator(summarizeConversationSchema),
  summarizeConversationController.handle,
);

router.post('/suggest-kb', suggestKbArticlesController.handle);

router.post('/release-notes', async (req, res, next) => {
  try {
    const packageId = String(req.body?.packageId || '');
    if (!packageId) {
      res.status(400).json({ message: 'Informe o packageId.', code: 'PACKAGE_ID_REQUIRED' });
      return;
    }
    const result = await releaseNotesAi.execute(packageId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
