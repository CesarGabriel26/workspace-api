import { NextFunction, Request, Response } from 'express';
import GetTicketUseCase from './getTicketUseCase';
import { GetTicketUseCaseDTO } from './getTicketUseCaseDTO';

export default class GetTicketController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await new GetTicketUseCase().execute(req.params as unknown as GetTicketUseCaseDTO);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
