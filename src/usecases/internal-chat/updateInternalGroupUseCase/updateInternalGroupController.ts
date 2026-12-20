import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import { getInternalChatActor } from '../internalChat.helpers';
import UpdateInternalGroupUseCase from './updateInternalGroupUseCase';
import { UpdateInternalGroupDTO } from './updateInternalGroupUseCaseDTO';

export default class UpdateInternalGroupController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new UpdateInternalGroupUseCase().execute(
        getInternalChatActor(req),
        String(req.params.chatId),
        req.body as UpdateInternalGroupDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
