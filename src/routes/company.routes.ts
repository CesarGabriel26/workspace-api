import { Router } from 'express';
import requestValidator from '../middleware/request-validator.middleware';
import { authMiddleware } from '../middleware/auth.middleware';
import createCompanyController, { createCompanySchema } from '../usecases/company/createCompanyUseCase';
import getCompanyController, { getCompanySchema } from '../usecases/company/getCompanyUseCase';
import listCompaniesController, { listCompaniesSchema } from '../usecases/company/listCompaniesUseCase';
import updateCompanyController, { updateCompanySchema } from '../usecases/company/updateCompanyUseCase';
import setClientCompaniesController, { setClientCompaniesSchema } from '../usecases/company/setClientCompaniesUseCase';
import listCompanyClientsController, { listCompanyClientsSchema } from '../usecases/company/listCompanyClientsUseCase';
import listCompanyTicketsController, { listCompanyTicketsSchema } from '../usecases/company/listCompanyTicketsUseCase';
import technicalSheetController, {
  companyIdParamSchema,
  updateTechnicalSheetSchema,
} from '../usecases/company/technicalSheetUseCase';

const router = Router();
router.get('/', authMiddleware, requestValidator(listCompaniesSchema), listCompaniesController.handle);
router.post('/', authMiddleware, requestValidator(createCompanySchema), createCompanyController.handle);
router.get('/:companyId', authMiddleware, requestValidator(getCompanySchema), getCompanyController.handle);
router.patch('/:companyId', authMiddleware, requestValidator(updateCompanySchema), updateCompanyController.handle);
router.delete('/:companyId', authMiddleware, requestValidator(companyIdParamSchema), technicalSheetController.deactivate);
router.get(
  '/:companyId/technical-sheet',
  authMiddleware,
  requestValidator(companyIdParamSchema),
  technicalSheetController.get,
);
router.put(
  '/:companyId/technical-sheet',
  authMiddleware,
  requestValidator(updateTechnicalSheetSchema),
  technicalSheetController.update,
);
router.get('/:companyId/clients', authMiddleware, requestValidator(listCompanyClientsSchema), listCompanyClientsController.handle);
router.get('/:companyId/tickets', authMiddleware, requestValidator(listCompanyTicketsSchema), listCompanyTicketsController.handle);
router.put('/clients/:clientId', authMiddleware, requestValidator(setClientCompaniesSchema), setClientCompaniesController.handle);
export default router;
