import { NextFunction, Request, Response } from 'express';
import CreateDepartmentUseCase from './createDepartmentUseCase';
import { CreateDepartmentDTO } from './createDepartmentUseCaseDTO';

export default class CreateDepartmentController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await new CreateDepartmentUseCase().execute(req.body as CreateDepartmentDTO);
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }
}
