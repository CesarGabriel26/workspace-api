import { Router } from 'express';
import requestValidator from '../middleware/request-validator.middleware';
import { authMiddleware } from '../middleware/auth.middleware';
import listLabelsController, { listLabelsSchema } from '../usecases/label/listLabelsUseCase';
import createLabelController, { createLabelSchema } from '../usecases/label/createLabelUseCase';

const router = Router();
router.get('/', authMiddleware, requestValidator(listLabelsSchema), listLabelsController.handle);
router.post('/', authMiddleware, requestValidator(createLabelSchema), createLabelController.handle);
export default router;
