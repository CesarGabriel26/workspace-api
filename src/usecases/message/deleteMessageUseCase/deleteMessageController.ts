import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import DeleteMessageUseCase from './deleteMessageUseCase';

export default class DeleteMessageController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new DeleteMessageUseCase().execute(String(req.params.messageId));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
