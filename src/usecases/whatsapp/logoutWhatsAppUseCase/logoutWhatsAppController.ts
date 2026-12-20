import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import LogoutWhatsAppUseCase from './logoutWhatsAppUseCase';

export default class LogoutWhatsAppController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new LogoutWhatsAppUseCase().execute(String(req.params.channelId));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
