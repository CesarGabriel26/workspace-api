import { NextFunction, Request, Response } from 'express';
import UpdateChannelUseCase from './updateChannelUseCase';
import { UpdateChannelDTO } from './updateChannelUseCaseDTO';

export default class UpdateChannelController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await new UpdateChannelUseCase().execute(
        String(req.params.channelId),
        req.body as UpdateChannelDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
