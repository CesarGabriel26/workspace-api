import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.middleware';
import requestValidator from '../middleware/request-validator.middleware';
import summarizeConversationController, {
  summarizeConversationSchema,
} from '../usecases/ai/summarizeConversationUseCase';

const router = Router();
router.use(authMiddleware);

router.post(
  '/summarize-conversation',
  requestValidator(summarizeConversationSchema),
  summarizeConversationController.handle,
);

export default router;
