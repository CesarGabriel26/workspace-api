import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import ListClientHistoryUseCase from './listClientHistoryUseCase';
import { ListClientHistoryDTO } from './listClientHistoryUseCaseDTO';

export default class ListClientHistoryController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ListClientHistoryUseCase().execute(
        String(req.params.clientId),
        req.query as unknown as ListClientHistoryDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
