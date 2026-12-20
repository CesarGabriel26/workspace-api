import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import { ticketActorFromReq } from '../ticket.helpers';
import FindOrOpenTicketUseCase from './findOrOpenTicketUseCase';
import { FindOrOpenTicketDTO } from './findOrOpenTicketUseCaseDTO';

export default class FindOrOpenTicketController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new FindOrOpenTicketUseCase().execute(
        req.body as FindOrOpenTicketDTO,
        ticketActorFromReq(req),
      );
      res.status(result.action === 'created' ? 201 : 200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
