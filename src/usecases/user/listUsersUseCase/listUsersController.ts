import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import ListUsersUseCase from './listUsersUseCase';
import { ListUsersUseCaseDTO } from './listUsersUseCaseDTO';

export default class ListUsersController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ListUsersUseCase().execute(
        req.query as unknown as ListUsersUseCaseDTO,
        req.auth!.userId,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
