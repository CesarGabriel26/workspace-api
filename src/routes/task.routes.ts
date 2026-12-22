import { Router } from 'express';
import requestValidator from '../middleware/request-validator.middleware';
import { authMiddleware } from '../middleware/auth.middleware';
import Joi from 'joi';
import { Segments } from '../middleware/request-validator.middleware';
import { mediaUploadMiddleware } from '../utils/media.util';
import listTasksController, { listTasksSchema } from '../usecases/task/listTasksUseCase';
import createTaskController, { createTaskSchema } from '../usecases/task/createTaskUseCase';
import ManageTasksController from '../usecases/task/manageTasksUseCase/manageTasksController';

const router = Router();
const manager = new ManageTasksController();
const taskParams = { [Segments.PARAMS]: Joi.object({ taskId: Joi.string().uuid().required() }) };
const notificationParams = { [Segments.PARAMS]: Joi.object({ userId: Joi.string().uuid().required() }) };
const notificationIdParams = { [Segments.PARAMS]: Joi.object({ notificationId: Joi.string().uuid().required() }) };
const updateTaskSchema = {
  [Segments.PARAMS]: Joi.object({ taskId: Joi.string().uuid().required() }),
  [Segments.BODY]: Joi.object({
    title: Joi.string().trim().min(1).max(255),
    description: Joi.string().allow('').max(10000),
    companyId: Joi.string().uuid().allow(null),
    assignedToId: Joi.string().uuid(),
    isInternal: Joi.boolean(),
    scheduledDate: Joi.date().iso().allow(null),
    scheduledTime: Joi.string().pattern(/^([01]\d|2[0-3]):[0-5]\d$/).allow(null),
  }).min(1).required(),
};
const statusSchema = {
  [Segments.PARAMS]: Joi.object({ taskId: Joi.string().uuid().required() }),
  [Segments.BODY]: Joi.object({
    status: Joi.string().valid('Agendado', 'Hoje', 'Vencido', 'Cancelado', 'Concluído').required(),
    completionDescription: Joi.string().allow('').max(10000),
  }).required(),
};
const commentSchema = {
  [Segments.PARAMS]: Joi.object({ taskId: Joi.string().uuid().required() }),
  [Segments.BODY]: Joi.object({ comment: Joi.string().trim().min(1).max(10000).required(), mentions: Joi.array().items(Joi.string().uuid()).default([]) }).required(),
};

router.get('/notifications/:userId/unread-count', authMiddleware, requestValidator(notificationParams), manager.unreadCount);
router.get('/notifications/:userId', authMiddleware, requestValidator(notificationParams), manager.listNotifications);
router.put('/notifications/:notificationId/read', authMiddleware, requestValidator(notificationIdParams), manager.markNotificationRead);
router.put('/notifications/:userId/read-all', authMiddleware, requestValidator(notificationParams), manager.markAllNotificationsRead);

router.get('/', authMiddleware, requestValidator(listTasksSchema), listTasksController.handle);
router.post('/', authMiddleware, requestValidator(createTaskSchema), createTaskController.handle);
router.get('/:taskId/comments', authMiddleware, requestValidator(taskParams), manager.get);
router.get('/:taskId', authMiddleware, requestValidator(taskParams), manager.get);
router.put('/:taskId', authMiddleware, requestValidator(updateTaskSchema), manager.update);
router.patch('/:taskId', authMiddleware, requestValidator(updateTaskSchema), manager.update);
router.put('/:taskId/status', authMiddleware, requestValidator(statusSchema), manager.updateStatus);
router.post('/:taskId/comments', authMiddleware, requestValidator(commentSchema), manager.addComment);
router.post('/:taskId/acknowledge', authMiddleware, requestValidator(taskParams), manager.acknowledge);
router.post('/:taskId/watch', authMiddleware, requestValidator(taskParams), manager.toggleWatch);
router.delete('/:taskId/watch', authMiddleware, requestValidator(taskParams), (req, res, next) => {
  req.body = { watching: false };
  return manager.toggleWatch(req as never, res, next);
});
router.put('/:taskId/transfer', authMiddleware, requestValidator({
  [Segments.PARAMS]: Joi.object({ taskId: Joi.string().uuid().required() }),
  [Segments.BODY]: Joi.object({ newAssignedToId: Joi.string().uuid().required(), comment: Joi.string().allow('').max(2000) }).required(),
}), manager.transfer);
router.put('/:taskId/schedule', authMiddleware, requestValidator({
  [Segments.PARAMS]: Joi.object({ taskId: Joi.string().uuid().required() }),
  [Segments.BODY]: Joi.object({ scheduledDate: Joi.date().iso().required(), scheduledTime: Joi.string().pattern(/^([01]\d|2[0-3]):[0-5]\d$/).allow(null) }).required(),
}), manager.schedule);
router.post('/:taskId/attachments', authMiddleware, requestValidator(taskParams), mediaUploadMiddleware.single('file'), manager.addAttachment);
router.get('/:taskId/attachments/:attachmentId/url', authMiddleware, requestValidator({
  [Segments.PARAMS]: Joi.object({ taskId: Joi.string().uuid().required(), attachmentId: Joi.string().uuid().required() }),
}), manager.attachmentUrl);
router.delete('/:taskId/attachments/:attachmentId', authMiddleware, requestValidator({
  [Segments.PARAMS]: Joi.object({ taskId: Joi.string().uuid().required(), attachmentId: Joi.string().uuid().required() }),
}), manager.removeAttachment);
export default router;
