import { Router } from 'express';
import requestValidator from '../middleware/request-validator.middleware';
import { authMiddleware } from '../middleware/auth.middleware';
import listChannelsController, { listChannelsSchema } from '../usecases/channel/listChannelsUseCase';
import createChannelController, { createChannelSchema } from '../usecases/channel/createChannelUseCase';
import getChannelController, { getChannelSchema } from '../usecases/channel/getChannelUseCase';
import updateChannelController, { updateChannelSchema } from '../usecases/channel/updateChannelUseCase';
import rotateWebchatSecretController, {
  rotateWebchatSecretSchema,
} from '../usecases/channel/rotateWebchatSecretUseCase';
import getWhatsAppStatusController, {
  getWhatsAppStatusSchema,
} from '../usecases/whatsapp/getWhatsAppStatusUseCase';
import connectWhatsAppController, {
  connectWhatsAppSchema,
} from '../usecases/whatsapp/connectWhatsAppUseCase';
import disconnectWhatsAppController, {
  disconnectWhatsAppSchema,
} from '../usecases/whatsapp/disconnectWhatsAppUseCase';
import logoutWhatsAppController, {
  logoutWhatsAppSchema,
} from '../usecases/whatsapp/logoutWhatsAppUseCase';

const router = Router();

router.get('/', authMiddleware, requestValidator(listChannelsSchema), listChannelsController.handle);
router.post('/', authMiddleware, requestValidator(createChannelSchema), createChannelController.handle);
router.get(
  '/:channelId',
  authMiddleware,
  requestValidator(getChannelSchema),
  getChannelController.handle,
);
router.patch(
  '/:channelId',
  authMiddleware,
  requestValidator(updateChannelSchema),
  updateChannelController.handle,
);
router.post(
  '/:channelId/rotate-secret',
  authMiddleware,
  requestValidator(rotateWebchatSecretSchema),
  rotateWebchatSecretController.handle,
);

// Gestão multi-instância de canais WhatsApp (por channelId)
router.get(
  '/:channelId/whatsapp/status',
  authMiddleware,
  requestValidator(getWhatsAppStatusSchema),
  getWhatsAppStatusController.handle,
);
router.post(
  '/:channelId/whatsapp/connect',
  authMiddleware,
  requestValidator(connectWhatsAppSchema),
  connectWhatsAppController.handle,
);
router.post(
  '/:channelId/whatsapp/disconnect',
  authMiddleware,
  requestValidator(disconnectWhatsAppSchema),
  disconnectWhatsAppController.handle,
);
router.post(
  '/:channelId/whatsapp/logout',
  authMiddleware,
  requestValidator(logoutWhatsAppSchema),
  logoutWhatsAppController.handle,
);

export default router;
