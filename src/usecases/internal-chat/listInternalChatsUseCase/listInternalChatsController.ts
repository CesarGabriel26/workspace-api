import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import { getInternalChatActor } from '../internalChat.helpers';
import ListInternalChatsUseCase from './listInternalChatsUseCase';

export default class ListInternalChatsController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ListInternalChatsUseCase().execute(getInternalChatActor(req));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
