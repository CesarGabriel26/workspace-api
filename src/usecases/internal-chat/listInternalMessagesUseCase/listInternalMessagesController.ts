import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import { getInternalChatActor } from '../internalChat.helpers';
import ListInternalMessagesUseCase from './listInternalMessagesUseCase';

export default class ListInternalMessagesController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ListInternalMessagesUseCase().execute(getInternalChatActor(req), {
        chatId: String(req.params.chatId),
        limit: Number(req.query.limit) || 40,
        before: typeof req.query.before === 'string' ? req.query.before : undefined,
      });
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
