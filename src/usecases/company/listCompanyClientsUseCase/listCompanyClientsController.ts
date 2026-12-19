import { NextFunction, Request, Response } from 'express';
import ListCompanyClientsUseCase from './listCompanyClientsUseCase';
import { ListCompanyClientsUseCaseDTO } from './listCompanyClientsUseCaseDTO';

export default class ListCompanyClientsController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const dto = { ...req.params, ...req.query } as unknown as ListCompanyClientsUseCaseDTO;
      const result = await new ListCompanyClientsUseCase().execute(dto);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
