import { Router } from 'express';
import requestValidator from '../middleware/request-validator.middleware';
import { authMiddleware } from '../middleware/auth.middleware';
import { createRateLimiter } from '../middleware/rate-limit.middleware';
import loginController, { loginSchema } from '../usecases/auth/loginUseCase';
import registerController, { registerSchema } from '../usecases/auth/registerUseCase';
import logoutController from '../usecases/auth/logoutUseCase';
import meController from '../usecases/auth/meUseCase';
import validateAllowedEmailController, {
  validateAllowedEmailSchema,
} from '../usecases/auth/validateAllowedEmailUseCase';
import checkPasswordResetController, {
  checkPasswordResetSchema,
} from '../usecases/auth/checkPasswordResetUseCase';
import resetPasswordController, {
  resetPasswordSchema,
} from '../usecases/auth/resetPasswordUseCase';
import listSessionsController from '../usecases/auth/listSessionsUseCase';
import renameSessionController, {
  renameSessionSchema,
} from '../usecases/auth/renameSessionUseCase';
import revokeSessionController, {
  revokeSessionSchema,
} from '../usecases/auth/revokeSessionUseCase';
import revokeOtherSessionsController from '../usecases/auth/revokeOtherSessionsUseCase';

const router = Router();
const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60_000,
  max: 30,
  keyPrefix: 'auth',
  message: 'Muitas tentativas de autenticação. Aguarde alguns minutos antes de tentar novamente.',
});

router.post('/login', authRateLimiter, requestValidator(loginSchema), loginController.handle);
router.post('/register', authRateLimiter, requestValidator(registerSchema), registerController.handle);
router.get(
  '/validate-email/:email',
  authRateLimiter,
  requestValidator(validateAllowedEmailSchema),
  validateAllowedEmailController.handle,
);
router.post(
  '/check-password-reset',
  authRateLimiter,
  requestValidator(checkPasswordResetSchema),
  checkPasswordResetController.handle,
);
router.post(
  '/reset-password',
  authRateLimiter,
  requestValidator(resetPasswordSchema),
  resetPasswordController.handle,
);

router.get('/me', authMiddleware, meController.handle);
router.get('/validate-token', authMiddleware, meController.handle);
router.post('/logout', authMiddleware, logoutController.handle);

router.get('/sessions', authMiddleware, listSessionsController.handle);
router.patch(
  '/sessions/:sessionId',
  authMiddleware,
  requestValidator(renameSessionSchema),
  renameSessionController.handle,
);
router.delete(
  '/sessions/:sessionId',
  authMiddleware,
  requestValidator(revokeSessionSchema),
  revokeSessionController.handle,
);
router.delete('/sessions', authMiddleware, revokeOtherSessionsController.handle);

export default router;
