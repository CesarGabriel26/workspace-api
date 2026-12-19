import { Router } from 'express';
import requestValidator from '../middleware/request-validator.middleware';
import { authMiddleware } from '../middleware/auth.middleware';
import listChannelsController, { listChannelsSchema } from '../usecases/channel/listChannelsUseCase';
import manageChannelController, {
  channelIdParamSchema,
  createChannelSchema,
  updateChannelSchema,
} from '../usecases/channel/manageChannelUseCase';
import manageWhatsAppController from '../usecases/whatsapp/manageWhatsAppUseCase';

const router = Router();

router.get('/', authMiddleware, requestValidator(listChannelsSchema), listChannelsController.handle);
router.post('/', authMiddleware, requestValidator(createChannelSchema), manageChannelController.create);
router.get(
  '/:channelId',
  authMiddleware,
  requestValidator(channelIdParamSchema),
  manageChannelController.get,
);
router.patch(
  '/:channelId',
  authMiddleware,
  requestValidator(updateChannelSchema),
  manageChannelController.update,
);
router.post(
  '/:channelId/rotate-secret',
  authMiddleware,
  requestValidator(channelIdParamSchema),
  manageChannelController.rotateSecret,
);

// Gestão multi-instância de canais WhatsApp (por channelId)
router.get(
  '/:channelId/whatsapp/status',
  authMiddleware,
  requestValidator(channelIdParamSchema),
  manageWhatsAppController.status,
);
router.post(
  '/:channelId/whatsapp/connect',
  authMiddleware,
  requestValidator(channelIdParamSchema),
  manageWhatsAppController.connect,
);
router.post(
  '/:channelId/whatsapp/disconnect',
  authMiddleware,
  requestValidator(channelIdParamSchema),
  manageWhatsAppController.disconnect,
);
router.post(
  '/:channelId/whatsapp/logout',
  authMiddleware,
  requestValidator(channelIdParamSchema),
  manageWhatsAppController.logout,
);

export default router;
