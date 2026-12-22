import Joi from 'joi';
import { Router } from 'express';
import { Segments } from '../middleware/request-validator.middleware';
import { authMiddleware } from '../middleware/auth.middleware';
import requestValidator from '../middleware/request-validator.middleware';
import { WorkspaceSettingsController } from '../usecases/settings/workspaceSettingsController';

const router = Router();
const controller = new WorkspaceSettingsController();
router.use(authMiddleware);
router.get('/', controller.listQuickReplies.bind(controller));
router.post('/', requestValidator({ [Segments.BODY]: Joi.object({ shortcut: Joi.string().trim().min(1).max(80).required(), title: Joi.string().trim().min(1).max(160).required(), message: Joi.string().max(4096).required() }) }), controller.createQuickReply.bind(controller));
router.put('/:id', requestValidator({ [Segments.PARAMS]: Joi.object({ id: Joi.string().uuid().required() }), [Segments.BODY]: Joi.object({ shortcut: Joi.string().trim().min(1).max(80).required(), title: Joi.string().trim().min(1).max(160).required(), message: Joi.string().max(4096).required() }) }), controller.updateQuickReply.bind(controller));
router.delete('/:id', requestValidator({ [Segments.PARAMS]: Joi.object({ id: Joi.string().uuid().required() }) }), controller.deleteQuickReply.bind(controller));
export default router;
