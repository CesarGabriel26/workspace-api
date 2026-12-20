import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import { ticketActorFromReq } from '../ticket.helpers';
import CloseTicketUseCase from './closeTicketUseCase';
import { CloseTicketDTO } from './closeTicketUseCaseDTO';

export default class CloseTicketController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new CloseTicketUseCase().execute(
        String(req.params.ticketId),
        req.body as CloseTicketDTO,
        ticketActorFromReq(req),
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
