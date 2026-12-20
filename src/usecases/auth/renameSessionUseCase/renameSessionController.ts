import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import RenameSessionUseCase from './renameSessionUseCase';

export default class RenameSessionController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new RenameSessionUseCase().execute(
        req.auth!.userId,
        String(req.params.sessionId),
        String(req.body.sessionName),
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
