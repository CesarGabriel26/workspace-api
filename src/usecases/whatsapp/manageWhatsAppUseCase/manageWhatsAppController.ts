import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import { whatsappChannelManager } from '../../../services/channels/whatsapp/whatsapp-channel.manager';

export default class ManageWhatsAppController {
  async status(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = whatsappChannelManager.getStatus(String(req.params.channelId));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async connect(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await whatsappChannelManager.connect(String(req.params.channelId));
      res.status(202).json(result);
    } catch (error) {
      next(error);
    }
  }

  async disconnect(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await whatsappChannelManager.disconnect(String(req.params.channelId));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async logout(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await whatsappChannelManager.logout(String(req.params.channelId));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
