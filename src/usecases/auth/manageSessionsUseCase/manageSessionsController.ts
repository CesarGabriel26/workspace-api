import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import ManageSessionsUseCase from './manageSessionsUseCase';

export default class ManageSessionsController {
  async list(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ManageSessionsUseCase().list(req.auth!.userId, req.auth!.sessionId);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async rename(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ManageSessionsUseCase().rename(
        req.auth!.userId,
        String(req.params.sessionId),
        String(req.body.sessionName),
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async revoke(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ManageSessionsUseCase().revoke(req.auth!.userId, String(req.params.sessionId));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async revokeOthers(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ManageSessionsUseCase().revokeOthers(req.auth!.userId, req.auth!.sessionId);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
