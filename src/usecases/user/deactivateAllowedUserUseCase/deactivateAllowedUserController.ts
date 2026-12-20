import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import DeactivateAllowedUserUseCase from './deactivateAllowedUserUseCase';

export default class DeactivateAllowedUserController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new DeactivateAllowedUserUseCase().execute(String(req.params.userId));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
