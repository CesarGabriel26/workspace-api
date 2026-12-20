import { NextFunction, Request, Response } from 'express';
import ResetPasswordUseCase from './resetPasswordUseCase';
import { ResetPasswordDTO } from './resetPasswordUseCaseDTO';

export default class ResetPasswordController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await new ResetPasswordUseCase().execute(req.body as ResetPasswordDTO);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
