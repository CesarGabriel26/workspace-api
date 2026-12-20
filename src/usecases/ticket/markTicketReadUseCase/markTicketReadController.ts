import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import MarkTicketReadUseCase from './markTicketReadUseCase';

export default class MarkTicketReadController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new MarkTicketReadUseCase().execute(String(req.params.ticketId));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
