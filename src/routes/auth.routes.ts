import { Router } from 'express';
import requestValidator from '../middleware/request-validator.middleware';
import { authMiddleware } from '../middleware/auth.middleware';
import loginController, { loginSchema } from '../usecases/auth/loginUseCase';
import registerController, { registerSchema } from '../usecases/auth/registerUseCase';
import logoutController from '../usecases/auth/logoutUseCase';
import meController from '../usecases/auth/meUseCase';
import validateAllowedEmailController, {
  validateAllowedEmailSchema,
} from '../usecases/auth/validateAllowedEmailUseCase';
import resetPasswordController, {
  checkPasswordResetSchema,
  resetPasswordSchema,
} from '../usecases/auth/resetPasswordUseCase';
import manageSessionsController, {
  renameSessionSchema,
  revokeSessionSchema,
} from '../usecases/auth/manageSessionsUseCase';

const router = Router();

router.post('/login', requestValidator(loginSchema), loginController.handle);
router.post('/register', requestValidator(registerSchema), registerController.handle);
router.get(
  '/validate-email/:email',
  requestValidator(validateAllowedEmailSchema),
  validateAllowedEmailController.handle,
);
router.post(
  '/check-password-reset',
  requestValidator(checkPasswordResetSchema),
  resetPasswordController.check,
);
router.post('/reset-password', requestValidator(resetPasswordSchema), resetPasswordController.handle);

router.get('/me', authMiddleware, meController.handle);
router.get('/validate-token', authMiddleware, meController.handle);
router.post('/logout', authMiddleware, logoutController.handle);

router.get('/sessions', authMiddleware, manageSessionsController.list);
router.patch(
  '/sessions/:sessionId',
  authMiddleware,
  requestValidator(renameSessionSchema),
  manageSessionsController.rename,
);
router.delete(
  '/sessions/:sessionId',
  authMiddleware,
  requestValidator(revokeSessionSchema),
  manageSessionsController.revoke,
);
router.delete('/sessions', authMiddleware, manageSessionsController.revokeOthers);

export default router;
