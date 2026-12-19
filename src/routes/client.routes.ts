import { Router } from 'express';
import requestValidator from '../middleware/request-validator.middleware';
import { authMiddleware } from '../middleware/auth.middleware';
import listClientsController, { listClientsSchema } from '../usecases/client/listClientsUseCase';
import manageClientController, {
  clientIdParamSchema,
  createClientSchema,
  updateClientSchema,
  mergeClientsSchema,
} from '../usecases/client/manageClientUseCase';

const router = Router();

router.get('/', authMiddleware, requestValidator(listClientsSchema), listClientsController.handle);
router.post('/', authMiddleware, requestValidator(createClientSchema), manageClientController.create);
router.get('/:clientId', authMiddleware, requestValidator(clientIdParamSchema), manageClientController.get);
router.patch('/:clientId', authMiddleware, requestValidator(updateClientSchema), manageClientController.update);
router.post('/:clientId/merge', authMiddleware, requestValidator(mergeClientsSchema), manageClientController.merge);

export default router;
