import { NextFunction, Request, Response } from 'express';
import UpdateDepartmentUseCase from './updateDepartmentUseCase';
import { UpdateDepartmentDTO } from './updateDepartmentUseCaseDTO';

export default class UpdateDepartmentController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await new UpdateDepartmentUseCase().execute(
        String(req.params.id),
        req.body as UpdateDepartmentDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
