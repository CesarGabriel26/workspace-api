import { NextFunction, Request, Response } from 'express';
import ResetPasswordUseCase from './resetPasswordUseCase';
import { CheckPasswordResetDTO, ResetPasswordDTO } from './resetPasswordUseCaseDTO';

export default class ResetPasswordController {
  async check(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await new ResetPasswordUseCase().check(req.body as CheckPasswordResetDTO);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await new ResetPasswordUseCase().execute(req.body as ResetPasswordDTO);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
