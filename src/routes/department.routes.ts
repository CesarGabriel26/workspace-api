import { Router } from 'express';
import requestValidator from '../middleware/request-validator.middleware';
import { authMiddleware } from '../middleware/auth.middleware';
import listDepartmentsController, { listDepartmentsSchema } from '../usecases/department/listDepartmentsUseCase';

const router = Router();
router.get('/', authMiddleware, requestValidator(listDepartmentsSchema), listDepartmentsController.handle);
export default router;
