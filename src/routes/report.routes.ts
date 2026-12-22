import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.middleware';
import requestValidator from '../middleware/request-validator.middleware';
import { reportDateSchema, ReportingController } from '../usecases/reporting/reportingUseCase';

const router = Router();
const controller = new ReportingController();
router.use(authMiddleware);
router.get('/tickets', requestValidator(reportDateSchema), controller.tickets.bind(controller));
router.get('/trends', requestValidator(reportDateSchema), controller.trends.bind(controller));
router.get('/user-performance', requestValidator(reportDateSchema), controller.userPerformance.bind(controller));
router.get('/product-quality', requestValidator(reportDateSchema), controller.productQuality.bind(controller));
export default router;
