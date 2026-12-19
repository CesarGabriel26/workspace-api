import { Router } from 'express';
import requestValidator from '../middleware/request-validator.middleware';
import { authMiddleware } from '../middleware/auth.middleware';
import listUsersController, { listUsersSchema } from '../usecases/user/listUsersUseCase';
import updateUserPreferencesController, {
  updateSignatureSchema,
  updateNotificationSettingsSchema,
  updateUserStatusSchema,
} from '../usecases/user/updateUserPreferencesUseCase';
import manageAllowedUsersController, {
  createAllowedUserSchema,
  updateAllowedUserSchema,
  userIdParamSchema,
  togglePasswordResetSchema,
} from '../usecases/user/manageAllowedUsersUseCase';

const router = Router();

router.get('/', authMiddleware, requestValidator(listUsersSchema), listUsersController.handle);

router.patch(
  '/me/signature',
  authMiddleware,
  requestValidator(updateSignatureSchema),
  updateUserPreferencesController.updateSignature,
);
router.patch(
  '/me/notifications',
  authMiddleware,
  requestValidator(updateNotificationSettingsSchema),
  updateUserPreferencesController.updateNotifications,
);
router.patch(
  '/me/status',
  authMiddleware,
  requestValidator(updateUserStatusSchema),
  updateUserPreferencesController.updateStatus,
);

router.get('/allowed', authMiddleware, manageAllowedUsersController.list);
router.post(
  '/allowed',
  authMiddleware,
  requestValidator(createAllowedUserSchema),
  manageAllowedUsersController.create,
);
router.patch(
  '/allowed/:userId',
  authMiddleware,
  requestValidator(updateAllowedUserSchema),
  manageAllowedUsersController.update,
);
router.delete(
  '/allowed/:userId',
  authMiddleware,
  requestValidator(userIdParamSchema),
  manageAllowedUsersController.deactivate,
);
router.patch(
  '/:userId/password-reset',
  authMiddleware,
  requestValidator(togglePasswordResetSchema),
  manageAllowedUsersController.togglePasswordReset,
);

export default router;
