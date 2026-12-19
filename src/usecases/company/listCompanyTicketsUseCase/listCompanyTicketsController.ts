import { NextFunction, Request, Response } from 'express';
import ListCompanyTicketsUseCase from './listCompanyTicketsUseCase';
import { ListCompanyTicketsUseCaseDTO } from './listCompanyTicketsUseCaseDTO';

export default class ListCompanyTicketsController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const dto = { ...req.params, ...req.query } as unknown as ListCompanyTicketsUseCaseDTO;
      const result = await new ListCompanyTicketsUseCase().execute(dto);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
