import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import { ticketActorFromReq } from '../ticket.helpers';
import TransferTicketUseCase from './transferTicketUseCase';
import { TransferTicketDTO } from './transferTicketUseCaseDTO';

export default class TransferTicketController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new TransferTicketUseCase().execute(
        String(req.params.ticketId),
        req.body as TransferTicketDTO,
        ticketActorFromReq(req),
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
