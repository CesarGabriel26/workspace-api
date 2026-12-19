import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import LogoutUseCase from './logoutUseCase';

export default class LogoutController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new LogoutUseCase().execute(req.auth!.sessionId);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
