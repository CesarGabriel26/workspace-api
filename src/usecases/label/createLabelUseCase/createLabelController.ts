import { NextFunction, Request, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import CreateLabelUseCase from './createLabelUseCase';
import { CreateLabelUseCaseDTO } from './createLabelUseCaseDTO';

export default class CreateLabelController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const authenticatedReq = req as AuthenticatedRequest;
      const result = await new CreateLabelUseCase().execute(req.body as CreateLabelUseCaseDTO, authenticatedReq.auth!.username);
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }
}
