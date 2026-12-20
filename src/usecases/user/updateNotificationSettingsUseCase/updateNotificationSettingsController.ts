import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import UpdateNotificationSettingsUseCase from './updateNotificationSettingsUseCase';
import { UpdateNotificationSettingsDTO } from './updateNotificationSettingsUseCaseDTO';

export default class UpdateNotificationSettingsController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new UpdateNotificationSettingsUseCase().execute(
        req.auth!.userId,
        req.body as UpdateNotificationSettingsDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
