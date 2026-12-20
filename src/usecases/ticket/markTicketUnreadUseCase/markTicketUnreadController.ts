import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import MarkTicketUnreadUseCase from './markTicketUnreadUseCase';
import { MarkTicketUnreadDTO } from './markTicketUnreadUseCaseDTO';

export default class MarkTicketUnreadController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new MarkTicketUnreadUseCase().execute(
        String(req.params.ticketId),
        req.body as MarkTicketUnreadDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
