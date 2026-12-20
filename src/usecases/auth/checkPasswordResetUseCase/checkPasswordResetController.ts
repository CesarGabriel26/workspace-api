import { NextFunction, Request, Response } from 'express';
import CheckPasswordResetUseCase from './checkPasswordResetUseCase';
import { CheckPasswordResetDTO } from './checkPasswordResetUseCaseDTO';

export default class CheckPasswordResetController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await new CheckPasswordResetUseCase().execute(req.body as CheckPasswordResetDTO);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
