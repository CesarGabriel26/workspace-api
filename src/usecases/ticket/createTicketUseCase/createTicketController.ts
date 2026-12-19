import { NextFunction, Request, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import CreateTicketUseCase from './createTicketUseCase';

export default class CreateTicketController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const auth = (req as AuthenticatedRequest).auth!;
      const result = await new CreateTicketUseCase().execute(req.body, auth.userId, auth.username);
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }
}
