import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import { getInternalChatActor } from '../internalChat.helpers';
import CreateInternalGroupUseCase from './createInternalGroupUseCase';
import { CreateInternalGroupDTO } from './createInternalGroupUseCaseDTO';

export default class CreateInternalGroupController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new CreateInternalGroupUseCase().execute(
        getInternalChatActor(req),
        req.body as CreateInternalGroupDTO,
      );
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }
}
