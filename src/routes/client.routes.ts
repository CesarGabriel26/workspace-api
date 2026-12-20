import { Router } from 'express';
import requestValidator from '../middleware/request-validator.middleware';
import { authMiddleware } from '../middleware/auth.middleware';
import listClientsController, { listClientsSchema } from '../usecases/client/listClientsUseCase';
import createClientController, { createClientSchema } from '../usecases/client/createClientUseCase';
import getClientController, { getClientSchema } from '../usecases/client/getClientUseCase';
import updateClientController, { updateClientSchema } from '../usecases/client/updateClientUseCase';
import mergeClientsController, { mergeClientsSchema } from '../usecases/client/mergeClientsUseCase';

const router = Router();

router.get('/', authMiddleware, requestValidator(listClientsSchema), listClientsController.handle);
router.post('/', authMiddleware, requestValidator(createClientSchema), createClientController.handle);
router.get('/:clientId', authMiddleware, requestValidator(getClientSchema), getClientController.handle);
router.patch('/:clientId', authMiddleware, requestValidator(updateClientSchema), updateClientController.handle);
router.post('/:clientId/merge', authMiddleware, requestValidator(mergeClientsSchema), mergeClientsController.handle);

export default router;
