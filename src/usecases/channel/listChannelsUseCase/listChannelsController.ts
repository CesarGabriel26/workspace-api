import { NextFunction, Request, Response } from 'express';
import ListChannelsUseCase from './listChannelsUseCase';
import { ListChannelsUseCaseDTO } from './listChannelsUseCaseDTO';

export default class ListChannelsController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await new ListChannelsUseCase().execute(req.query as unknown as ListChannelsUseCaseDTO);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
