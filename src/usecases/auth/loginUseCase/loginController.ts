import { NextFunction, Request, Response } from 'express';
import { extractClientIp } from '../../../utils/user-serializer.util';
import LoginUseCase from './loginUseCase';
import { LoginUseCaseDTO } from './loginUseCaseDTO';

export default class LoginController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await new LoginUseCase().execute(req.body as LoginUseCaseDTO, {
        userAgent: req.header('user-agent') || '',
        ipAddress: extractClientIp(req),
      });
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
