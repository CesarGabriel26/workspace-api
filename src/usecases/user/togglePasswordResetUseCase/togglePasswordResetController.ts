import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import TogglePasswordResetUseCase from './togglePasswordResetUseCase';
import { TogglePasswordResetDTO } from './togglePasswordResetUseCaseDTO';

export default class TogglePasswordResetController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new TogglePasswordResetUseCase().execute(
        String(req.params.userId),
        req.body as TogglePasswordResetDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
