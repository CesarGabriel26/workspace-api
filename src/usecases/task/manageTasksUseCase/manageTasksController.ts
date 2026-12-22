import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import ManageTasksUseCase from './manageTasksUseCase';

export default class ManageTasksController {
  private readonly useCase = new ManageTasksUseCase();

  private actor(req: AuthenticatedRequest) {
    const auth = req.auth!;
    return { userId: auth.userId, username: auth.username };
  }

  private async run(req: AuthenticatedRequest, res: Response, next: NextFunction, action: () => Promise<unknown>, status = 200) {
    try {
      res.status(status).json(await action());
    } catch (error) {
      next(error);
    }
  }

  get = (req: AuthenticatedRequest, res: Response, next: NextFunction) =>
    this.run(req, res, next, () => this.useCase.get(String(req.params.taskId), req.auth?.userId));

  toggleWatch = (req: AuthenticatedRequest, res: Response, next: NextFunction) =>
    this.run(req, res, next, () => {
      const desired = req.body?.watching !== undefined ? Boolean(req.body.watching) : undefined;
      return this.useCase.toggleWatch(String(req.params.taskId), req.auth!.userId, desired);
    });

  update = (req: AuthenticatedRequest, res: Response, next: NextFunction) =>
    this.run(req, res, next, () => this.useCase.update(String(req.params.taskId), req.body, this.actor(req)));

  updateStatus = (req: AuthenticatedRequest, res: Response, next: NextFunction) =>
    this.run(req, res, next, () => this.useCase.updateStatus(String(req.params.taskId), req.body.status, req.body.completionDescription, this.actor(req)));

  addComment = (req: AuthenticatedRequest, res: Response, next: NextFunction) =>
    this.run(req, res, next, () => this.useCase.addComment(String(req.params.taskId), req.body.comment, req.body.mentions || [], this.actor(req)), 201);

  transfer = (req: AuthenticatedRequest, res: Response, next: NextFunction) =>
    this.run(req, res, next, () => this.useCase.transfer(String(req.params.taskId), req.body.newAssignedToId, req.body.comment, this.actor(req)));

  schedule = (req: AuthenticatedRequest, res: Response, next: NextFunction) =>
    this.run(req, res, next, () => this.useCase.schedule(String(req.params.taskId), req.body.scheduledDate, req.body.scheduledTime, this.actor(req)));

  acknowledge = (req: AuthenticatedRequest, res: Response, next: NextFunction) =>
    this.run(req, res, next, () => this.useCase.acknowledge(String(req.params.taskId), this.actor(req)));

  listNotifications = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 30));
    const unreadOnly = req.query.unreadOnly === 'true';
    return this.run(req, res, next, () => this.useCase.listNotifications(String(req.params.userId), this.actor(req), unreadOnly, page, pageSize));
  };

  unreadCount = (req: AuthenticatedRequest, res: Response, next: NextFunction) =>
    this.run(req, res, next, async () => {
      const result = await this.useCase.listNotifications(String(req.params.userId), this.actor(req), true, 1, 1);
      return { count: result.pagination.totalItems };
    });

  markNotificationRead = (req: AuthenticatedRequest, res: Response, next: NextFunction) =>
    this.run(req, res, next, () => this.useCase.markNotificationRead(String(req.params.notificationId), this.actor(req)));

  markAllNotificationsRead = (req: AuthenticatedRequest, res: Response, next: NextFunction) =>
    this.run(req, res, next, () => this.useCase.markAllNotificationsRead(String(req.params.userId), this.actor(req)));

  addAttachment = (req: AuthenticatedRequest, res: Response, next: NextFunction) =>
    this.run(req, res, next, () => this.useCase.addAttachment(String(req.params.taskId), req.file!, this.actor(req)), 201);

  attachmentUrl = (req: AuthenticatedRequest, res: Response, next: NextFunction) =>
    this.run(req, res, next, () => this.useCase.attachmentUrl(String(req.params.taskId), String(req.params.attachmentId)));

  removeAttachment = (req: AuthenticatedRequest, res: Response, next: NextFunction) =>
    this.run(req, res, next, () => this.useCase.removeAttachment(String(req.params.taskId), String(req.params.attachmentId)));
}
