import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import RevokeOtherSessionsUseCase from './revokeOtherSessionsUseCase';

export default class RevokeOtherSessionsController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new RevokeOtherSessionsUseCase().execute(
        req.auth!.userId,
        req.auth!.sessionId,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
