import { NextFunction, Request, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import ListTasksUseCase from './listTasksUseCase';
import { ListTasksUseCaseDTO } from './listTasksUseCaseDTO';

export default class ListTasksController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const authenticatedReq = req as AuthenticatedRequest;
      const dto = req.query as unknown as ListTasksUseCaseDTO;
      const result = await new ListTasksUseCase().execute(dto, authenticatedReq.auth?.userId);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
