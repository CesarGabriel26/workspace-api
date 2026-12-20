import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import UpdateAllowedUserUseCase from './updateAllowedUserUseCase';
import { UpdateAllowedUserDTO } from './updateAllowedUserUseCaseDTO';

export default class UpdateAllowedUserController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new UpdateAllowedUserUseCase().execute(
        String(req.params.userId),
        req.body as UpdateAllowedUserDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
