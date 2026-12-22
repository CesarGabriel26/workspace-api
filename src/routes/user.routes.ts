import { Router } from 'express';
import requestValidator from '../middleware/request-validator.middleware';
import { authMiddleware } from '../middleware/auth.middleware';
import listUsersController, { listUsersSchema } from '../usecases/user/listUsersUseCase';
import updateSignatureController, {
  updateSignatureSchema,
} from '../usecases/user/updateSignatureUseCase';
import updateNotificationSettingsController, {
  updateNotificationSettingsSchema,
} from '../usecases/user/updateNotificationSettingsUseCase';
import updateUserStatusController, {
  updateUserStatusSchema,
} from '../usecases/user/updateUserStatusUseCase';
import listAllowedUsersController from '../usecases/user/listAllowedUsersUseCase';
import createAllowedUserController, {
  createAllowedUserSchema,
} from '../usecases/user/createAllowedUserUseCase';
import updateAllowedUserController, {
  updateAllowedUserSchema,
} from '../usecases/user/updateAllowedUserUseCase';
import deactivateAllowedUserController, {
  deactivateAllowedUserSchema,
} from '../usecases/user/deactivateAllowedUserUseCase';
import togglePasswordResetController, {
  togglePasswordResetSchema,
} from '../usecases/user/togglePasswordResetUseCase';
import { adminMiddleware } from '../middleware/admin.middleware';

const router = Router();

router.get('/', authMiddleware, requestValidator(listUsersSchema), listUsersController.handle);

router.patch(
  '/me/signature',
  authMiddleware,
  requestValidator(updateSignatureSchema),
  updateSignatureController.handle,
);
router.patch(
  '/me/notifications',
  authMiddleware,
  requestValidator(updateNotificationSettingsSchema),
  updateNotificationSettingsController.handle,
);
router.patch(
  '/me/status',
  authMiddleware,
  requestValidator(updateUserStatusSchema),
  updateUserStatusController.handle,
);

router.get('/allowed', authMiddleware, adminMiddleware, listAllowedUsersController.handle);
router.post(
  '/allowed',
  authMiddleware,
  adminMiddleware,
  requestValidator(createAllowedUserSchema),
  createAllowedUserController.handle,
);
router.patch(
  '/allowed/:userId',
  authMiddleware,
  adminMiddleware,
  requestValidator(updateAllowedUserSchema),
  updateAllowedUserController.handle,
);
router.delete(
  '/allowed/:userId',
  authMiddleware,
  adminMiddleware,
  requestValidator(deactivateAllowedUserSchema),
  deactivateAllowedUserController.handle,
);
router.patch(
  '/:userId/password-reset',
  authMiddleware,
  adminMiddleware,
  requestValidator(togglePasswordResetSchema),
  togglePasswordResetController.handle,
);

export default router;
