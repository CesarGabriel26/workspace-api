import { NextFunction, Request, Response } from 'express';
import ListDepartmentsUseCase from './listDepartmentsUseCase';
import { ListDepartmentsUseCaseDTO } from './listDepartmentsUseCaseDTO';

export default class ListDepartmentsController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await new ListDepartmentsUseCase().execute(req.query as unknown as ListDepartmentsUseCaseDTO);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
