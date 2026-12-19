import { NextFunction, Request, Response } from 'express';
import GetCompanyUseCase from './getCompanyUseCase';
import { GetCompanyUseCaseDTO } from './getCompanyUseCaseDTO';

export default class GetCompanyController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await new GetCompanyUseCase().execute(req.params as unknown as GetCompanyUseCaseDTO);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
