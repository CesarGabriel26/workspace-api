import { NextFunction, Request, Response } from 'express';
import MergeClientsUseCase from './mergeClientsUseCase';
import { MergeClientsDTO } from './mergeClientsUseCaseDTO';

export default class MergeClientsController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await new MergeClientsUseCase().execute(
        String(req.params.clientId),
        req.body as MergeClientsDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
