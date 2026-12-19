import { NextFunction, Request, Response } from 'express';
import ListLabelsUseCase from './listLabelsUseCase';
import { ListLabelsUseCaseDTO } from './listLabelsUseCaseDTO';

export default class ListLabelsController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await new ListLabelsUseCase().execute(req.query as unknown as ListLabelsUseCaseDTO);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
