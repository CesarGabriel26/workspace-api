import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import UpdateUserStatusUseCase from './updateUserStatusUseCase';
import { UpdateUserStatusDTO } from './updateUserStatusUseCaseDTO';

export default class UpdateUserStatusController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new UpdateUserStatusUseCase().execute(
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
