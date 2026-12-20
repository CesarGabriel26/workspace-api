import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import { ticketActorFromReq } from '../ticket.helpers';
import AcceptTicketUseCase from './acceptTicketUseCase';
import { AcceptTicketDTO } from './acceptTicketUseCaseDTO';

export default class AcceptTicketController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new AcceptTicketUseCase().execute(
        String(req.params.ticketId),
        req.body as AcceptTicketDTO,
        ticketActorFromReq(req),
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
