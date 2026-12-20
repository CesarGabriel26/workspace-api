import { NextFunction, Request, Response } from 'express';
import RotateWebchatSecretUseCase from './rotateWebchatSecretUseCase';

export default class RotateWebchatSecretController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await new RotateWebchatSecretUseCase().execute(String(req.params.channelId));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
