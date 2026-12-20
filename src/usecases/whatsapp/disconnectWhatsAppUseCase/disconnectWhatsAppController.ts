import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import DisconnectWhatsAppUseCase from './disconnectWhatsAppUseCase';

export default class DisconnectWhatsAppController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new DisconnectWhatsAppUseCase().execute(String(req.params.channelId));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
