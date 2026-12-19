import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import UpdateUserPreferencesUseCase from './updateUserPreferencesUseCase';
import {
  UpdateNotificationSettingsDTO,
  UpdateSignatureDTO,
  UpdateUserStatusDTO,
} from './updateUserPreferencesUseCaseDTO';

export default class UpdateUserPreferencesController {
  async updateSignature(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new UpdateUserPreferencesUseCase().updateSignature(
        req.auth!.userId,
        req.body as UpdateSignatureDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async updateNotifications(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new UpdateUserPreferencesUseCase().updateNotifications(
        req.auth!.userId,
        req.body as UpdateNotificationSettingsDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async updateStatus(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new UpdateUserPreferencesUseCase().updateStatus(
        req.auth!.userId,
        req.auth!.username,
        req.body as UpdateUserStatusDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
