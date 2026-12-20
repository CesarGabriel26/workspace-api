import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import { getInternalChatActor } from '../internalChat.helpers';
import DeleteInternalMessageUseCase from './deleteInternalMessageUseCase';

export default class DeleteInternalMessageController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new DeleteInternalMessageUseCase().execute(
        getInternalChatActor(req),
        String(req.params.messageId),
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
