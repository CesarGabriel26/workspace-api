import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import ListAllowedUsersUseCase from './listAllowedUsersUseCase';

export default class ListAllowedUsersController {
  async handle(_req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ListAllowedUsersUseCase().execute();
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
