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
import getTechnicalSheetController, {
  getTechnicalSheetSchema,
} from '../usecases/company/getTechnicalSheetUseCase';
import updateTechnicalSheetController, {
  updateTechnicalSheetSchema,
} from '../usecases/company/updateTechnicalSheetUseCase';
import deactivateCompanyController, {
  deactivateCompanySchema,
} from '../usecases/company/deactivateCompanyUseCase';
import linkClientToCompanyController, {
  linkClientToCompanySchema,
} from '../usecases/company/linkClientToCompanyUseCase/linkClientToCompanyController';
import syncCompaniesFromChamadosController, {
  syncCompaniesFromChamadosSchema,
} from '../usecases/company/syncCompaniesFromChamadosUseCase';

const router = Router();
const linkClientToCompany = new linkClientToCompanyController();
router.get('/', authMiddleware, requestValidator(listCompaniesSchema), listCompaniesController.handle);
router.post('/', authMiddleware, requestValidator(createCompanySchema), createCompanyController.handle);
router.post(
  '/sync-chamados',
  authMiddleware,
  requestValidator(syncCompaniesFromChamadosSchema),
  syncCompaniesFromChamadosController.handle,
);
router.get('/:companyId', authMiddleware, requestValidator(getCompanySchema), getCompanyController.handle);
router.patch('/:companyId', authMiddleware, requestValidator(updateCompanySchema), updateCompanyController.handle);
router.delete('/:companyId', authMiddleware, requestValidator(deactivateCompanySchema), deactivateCompanyController.handle);
router.get(
  '/:companyId/technical-sheet',
  authMiddleware,
  requestValidator(getTechnicalSheetSchema),
  getTechnicalSheetController.handle,
);
router.put(
  '/:companyId/technical-sheet',
  authMiddleware,
  requestValidator(updateTechnicalSheetSchema),
  updateTechnicalSheetController.handle,
);
router.get('/:companyId/clients', authMiddleware, requestValidator(listCompanyClientsSchema), listCompanyClientsController.handle);
router.get('/:companyId/tickets', authMiddleware, requestValidator(listCompanyTicketsSchema), listCompanyTicketsController.handle);
router.post('/:companyId/clients/:clientId', authMiddleware, requestValidator(linkClientToCompanySchema), linkClientToCompany.handle.bind(linkClientToCompany));
router.put('/clients/:clientId', authMiddleware, requestValidator(setClientCompaniesSchema), setClientCompaniesController.handle);
export default router;
