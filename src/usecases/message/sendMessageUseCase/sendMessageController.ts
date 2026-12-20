import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import SendMessageUseCase from './sendMessageUseCase';
import { SendMessageDTO } from './sendMessageUseCaseDTO';

export default class SendMessageController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const auth = req.auth!;
      const result = await new SendMessageUseCase().execute(
        req.body as SendMessageDTO,
        { userId: auth.userId, username: auth.username, user: auth.user },
        req.file,
      );
      res.status(result.duplicate ? 200 : 201).json(result);
    } catch (error) {
      next(error);
    }
  }
}
