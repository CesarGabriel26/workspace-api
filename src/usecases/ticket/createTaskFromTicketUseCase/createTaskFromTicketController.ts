import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import { ticketActorFromReq } from '../ticket.helpers';
import CreateTaskFromTicketUseCase from './createTaskFromTicketUseCase';
import { CreateTaskFromTicketDTO } from './createTaskFromTicketUseCaseDTO';

export default class CreateTaskFromTicketController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new CreateTaskFromTicketUseCase().execute(
        String(req.params.ticketId),
        req.body as CreateTaskFromTicketDTO,
        ticketActorFromReq(req),
      );
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }
}
