import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import ConnectWhatsAppUseCase from './connectWhatsAppUseCase';

export default class ConnectWhatsAppController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ConnectWhatsAppUseCase().execute(String(req.params.channelId));
      res.status(202).json(result);
    } catch (error) {
      next(error);
    }
  }
}
