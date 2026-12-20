import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import UpdateSignatureUseCase from './updateSignatureUseCase';
import { UpdateSignatureDTO } from './updateSignatureUseCaseDTO';

export default class UpdateSignatureController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new UpdateSignatureUseCase().execute(
        req.auth!.userId,
        req.body as UpdateSignatureDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
