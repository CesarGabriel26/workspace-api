import { NextFunction, Request, Response } from 'express';
import CreateCompanyUseCase from './createCompanyUseCase';
import { CreateCompanyUseCaseDTO } from './createCompanyUseCaseDTO';

export default class CreateCompanyController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await new CreateCompanyUseCase().execute(req.body as CreateCompanyUseCaseDTO);
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }
}
