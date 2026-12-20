import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import ListSessionsUseCase from './listSessionsUseCase';

export default class ListSessionsController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ListSessionsUseCase().execute(req.auth!.userId, req.auth!.sessionId);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
