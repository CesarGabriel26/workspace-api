import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import HibernateTicketUseCase from './hibernateTicketUseCase';
import { HibernateTicketDTO } from './hibernateTicketUseCaseDTO';

export default class HibernateTicketController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new HibernateTicketUseCase().execute(
        String(req.params.ticketId),
        req.body as HibernateTicketDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
