import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import { getInternalChatActor } from '../internalChat.helpers';
import StartDirectChatUseCase from './startDirectChatUseCase';
import { StartDirectChatDTO } from './startDirectChatUseCaseDTO';

export default class StartDirectChatController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new StartDirectChatUseCase().execute(
        getInternalChatActor(req),
        req.body as StartDirectChatDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
