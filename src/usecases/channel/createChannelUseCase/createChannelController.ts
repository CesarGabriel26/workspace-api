import { NextFunction, Request, Response } from 'express';
import CreateChannelUseCase from './createChannelUseCase';
import { CreateChannelDTO } from './createChannelUseCaseDTO';

export default class CreateChannelController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await new CreateChannelUseCase().execute(req.body as CreateChannelDTO);
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }
}
