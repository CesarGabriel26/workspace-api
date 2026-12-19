import { Router } from 'express';
import requestValidator from '../middleware/request-validator.middleware';
import { authMiddleware } from '../middleware/auth.middleware';
import listTasksController, { listTasksSchema } from '../usecases/task/listTasksUseCase';
import createTaskController, { createTaskSchema } from '../usecases/task/createTaskUseCase';

const router = Router();
router.get('/', authMiddleware, requestValidator(listTasksSchema), listTasksController.handle);
router.post('/', authMiddleware, requestValidator(createTaskSchema), createTaskController.handle);
export default router;
