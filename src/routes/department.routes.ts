import { Router } from 'express';
import requestValidator from '../middleware/request-validator.middleware';
import { authMiddleware } from '../middleware/auth.middleware';
import listDepartmentsController, { listDepartmentsSchema } from '../usecases/department/listDepartmentsUseCase';
import getDepartmentController, { getDepartmentSchema } from '../usecases/department/getDepartmentUseCase';
import createDepartmentController, { createDepartmentSchema } from '../usecases/department/createDepartmentUseCase';
import updateDepartmentController, { updateDepartmentSchema } from '../usecases/department/updateDepartmentUseCase';

const router = Router();

router.use(authMiddleware);

router.get('/', requestValidator(listDepartmentsSchema), listDepartmentsController.handle);
router.get('/:id', requestValidator(getDepartmentSchema), getDepartmentController.handle);
router.post('/', requestValidator(createDepartmentSchema), createDepartmentController.handle);
router.patch('/:id', requestValidator(updateDepartmentSchema), updateDepartmentController.handle);
router.put('/:id', requestValidator(updateDepartmentSchema), updateDepartmentController.handle);

export default router;
