import { NextFunction, Request, Response } from 'express';
import ListTicketMessagesUseCase from './listTicketMessagesUseCase';
import { ListTicketMessagesUseCaseDTO } from './listTicketMessagesUseCaseDTO';

export default class ListTicketMessagesController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const dto = { ...req.params, ...req.query } as unknown as ListTicketMessagesUseCaseDTO;
      const result = await new ListTicketMessagesUseCase().execute(dto);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
