import { NextFunction, Request, Response } from 'express';
import ListClientsUseCase from './listClientsUseCase';
import { ListClientsUseCaseDTO } from './listClientsUseCaseDTO';

export default class ListClientsController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await new ListClientsUseCase().execute(req.query as unknown as ListClientsUseCaseDTO);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
