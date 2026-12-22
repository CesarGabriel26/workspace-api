import Joi from 'joi';
import { Router } from 'express';
import { Segments } from '../middleware/request-validator.middleware';
import { authMiddleware } from '../middleware/auth.middleware';
import requestValidator from '../middleware/request-validator.middleware';
import { WorkspaceSettingsController } from '../usecases/settings/workspaceSettingsController';

const router = Router();
const controller = new WorkspaceSettingsController();
const idParams = (key: string) => ({ [Segments.PARAMS]: Joi.object({ [key]: Joi.string().uuid().required() }) });

router.use(authMiddleware);

router.get('/closures', controller.listClosures.bind(controller));
router.post('/closures', requestValidator({ [Segments.BODY]: Joi.object({ reason: Joi.string().trim().min(1).max(255).required(), activities: Joi.array().items(Joi.string().trim().min(1).max(255)).default([]) }) }), controller.createClosure.bind(controller));
router.put('/closures/:id', requestValidator({ [Segments.PARAMS]: Joi.object({ id: Joi.string().uuid().required() }), [Segments.BODY]: Joi.object({ reason: Joi.string().trim().min(1).max(255).required(), activities: Joi.array().items(Joi.string().trim().min(1).max(255)).min(1).required() }) }), controller.updateClosure.bind(controller));
router.delete('/closures/:id', requestValidator(idParams('id')), controller.deleteClosure.bind(controller));
router.delete('/closures/:id/activities/:activityId', requestValidator({ [Segments.PARAMS]: Joi.object({ id: Joi.string().uuid().required(), activityId: Joi.string().uuid().required() }) }), controller.deleteClosureActivity.bind(controller));

router.get('/business-hours', controller.getBusinessHours.bind(controller));
router.put('/business-hours', requestValidator({ [Segments.BODY]: Joi.object({
  timezone: Joi.string().trim().max(80).default('America/Sao_Paulo'),
  days: Joi.array().items(Joi.object({ weekday: Joi.number().integer().min(0).max(6).required(), isOpen: Joi.boolean().required(), start: Joi.string().pattern(/^([01]\d|2[0-3]):[0-5]\d$/).required(), end: Joi.string().pattern(/^([01]\d|2[0-3]):[0-5]\d$/).required() })).length(7).required(),
  holidays: Joi.array().items(Joi.string().pattern(/^(\d{2}-\d{2}|\d{4}-\d{2}-\d{2})$/)).default([]),
}).required() }), controller.updateBusinessHours.bind(controller));

router.get('/bot/messages', controller.listBotMessages.bind(controller));
router.put('/bot/messages/:key', requestValidator({ [Segments.PARAMS]: Joi.object({ key: Joi.string().valid('welcome', 'invalidOption', 'financialInvoiceLink', 'closure', 'awayHours').required() }), [Segments.BODY]: Joi.object({ content: Joi.string().max(4096).required(), isEnabled: Joi.boolean().default(true) }) }), controller.updateBotMessage.bind(controller));
router.post('/bot/messages/:key/reset', requestValidator({ [Segments.PARAMS]: Joi.object({ key: Joi.string().valid('welcome', 'invalidOption', 'financialInvoiceLink', 'closure', 'awayHours').required() }) }), controller.resetBotMessage.bind(controller));
router.get('/bot/menu', controller.listBotMenu.bind(controller));
router.post('/bot/menu', requestValidator({ [Segments.BODY]: Joi.object({ optionKey: Joi.string().trim().min(1).max(40).required(), label: Joi.string().trim().min(1).max(160).required(), department: Joi.string().trim().min(1).max(60).required(), replyContent: Joi.string().allow('').required(), sortOrder: Joi.number().integer().default(0), isEnabled: Joi.boolean().default(true) }) }), controller.createBotMenu.bind(controller));
router.put('/bot/menu/:id', requestValidator({ [Segments.PARAMS]: Joi.object({ id: Joi.string().uuid().required() }), [Segments.BODY]: Joi.object({ optionKey: Joi.string().trim().max(40), label: Joi.string().trim().max(160), department: Joi.string().trim().max(60), replyContent: Joi.string().allow(''), sortOrder: Joi.number().integer(), isEnabled: Joi.boolean() }).min(1) }), controller.updateBotMenu.bind(controller));
router.delete('/bot/menu/:id', requestValidator(idParams('id')), controller.deleteBotMenu.bind(controller));

export default router;
