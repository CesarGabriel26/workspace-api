import { NextFunction, Request, Response } from 'express';
import GetChannelUseCase from './getChannelUseCase';

export default class GetChannelController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await new GetChannelUseCase().execute(String(req.params.channelId));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
