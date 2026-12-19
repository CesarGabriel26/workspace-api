import { NextFunction, Request, Response } from 'express';
import SetTicketLabelsUseCase from './setTicketLabelsUseCase';
import { SetTicketLabelsUseCaseDTO } from './setTicketLabelsUseCaseDTO';

export default class SetTicketLabelsController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const dto = { ...req.params, ...req.body } as SetTicketLabelsUseCaseDTO;
      const result = await new SetTicketLabelsUseCase().execute(dto);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
