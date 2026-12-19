import { NextFunction, Request, Response } from 'express';
import ListCompaniesUseCase from './listCompaniesUseCase';
import { ListCompaniesUseCaseDTO } from './listCompaniesUseCaseDTO';

export default class ListCompaniesController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await new ListCompaniesUseCase().execute(req.query as unknown as ListCompaniesUseCaseDTO);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
