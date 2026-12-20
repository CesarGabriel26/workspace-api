import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import ListClosedTicketsUseCase from './listClosedTicketsUseCase';
import { ListClosedTicketsDTO } from './listClosedTicketsUseCaseDTO';

export default class ListClosedTicketsController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ListClosedTicketsUseCase().execute(
        req.query as unknown as ListClosedTicketsDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
