import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import EditMessageUseCase from './editMessageUseCase';
import { EditMessageDTO } from './editMessageUseCaseDTO';

export default class EditMessageController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new EditMessageUseCase().execute(
        String(req.params.messageId),
        req.body as EditMessageDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
