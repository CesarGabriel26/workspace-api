import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import { getInternalChatActor } from '../internalChat.helpers';
import MarkInternalChatReadUseCase from './markInternalChatReadUseCase';

export default class MarkInternalChatReadController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new MarkInternalChatReadUseCase().execute(
        getInternalChatActor(req),
        String(req.params.chatId),
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
