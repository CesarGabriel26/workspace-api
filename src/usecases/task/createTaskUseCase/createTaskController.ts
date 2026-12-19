import { NextFunction, Request, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import CreateTaskUseCase from './createTaskUseCase';
import { CreateTaskUseCaseDTO } from './createTaskUseCaseDTO';

export default class CreateTaskController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const authenticatedReq = req as AuthenticatedRequest;
      const result = await new CreateTaskUseCase().execute(req.body as CreateTaskUseCaseDTO, authenticatedReq.auth!.userId);
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }
}
