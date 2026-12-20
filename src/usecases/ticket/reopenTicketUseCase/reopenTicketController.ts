import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import { ticketActorFromReq } from '../ticket.helpers';
import ReopenTicketUseCase from './reopenTicketUseCase';

export default class ReopenTicketController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ReopenTicketUseCase().execute(
        String(req.params.ticketId),
        ticketActorFromReq(req),
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
