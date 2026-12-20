import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import RevokeSessionUseCase from './revokeSessionUseCase';

export default class RevokeSessionController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new RevokeSessionUseCase().execute(
        req.auth!.userId,
        String(req.params.sessionId),
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
