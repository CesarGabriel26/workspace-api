import { NextFunction, Request, Response } from 'express';
import GetDepartmentUseCase from './getDepartmentUseCase';

export default class GetDepartmentController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await new GetDepartmentUseCase().execute(String(req.params.id));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
