import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import { getInternalChatActor } from '../internalChat.helpers';
import EditInternalMessageUseCase from './editInternalMessageUseCase';
import { EditInternalMessageDTO } from './editInternalMessageUseCaseDTO';

export default class EditInternalMessageController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new EditInternalMessageUseCase().execute(
        getInternalChatActor(req),
        String(req.params.messageId),
        req.body as EditInternalMessageDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
