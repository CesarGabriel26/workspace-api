import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import GetWhatsAppStatusUseCase from './getWhatsAppStatusUseCase';

export default class GetWhatsAppStatusController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = new GetWhatsAppStatusUseCase().execute(String(req.params.channelId));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
