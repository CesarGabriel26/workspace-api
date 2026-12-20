import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import { getInternalChatActor } from '../internalChat.helpers';
import SendInternalMessageUseCase from './sendInternalMessageUseCase';
import { SendInternalMessageDTO } from './sendInternalMessageUseCaseDTO';

export default class SendInternalMessageController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new SendInternalMessageUseCase().execute(
        getInternalChatActor(req),
        String(req.params.chatId),
        req.body as SendInternalMessageDTO,
        req.file,
      );
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }
}
