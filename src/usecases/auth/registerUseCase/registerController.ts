import { NextFunction, Request, Response } from 'express';
import RegisterUseCase from './registerUseCase';
import { RegisterUseCaseDTO } from './registerUseCaseDTO';

export default class RegisterController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await new RegisterUseCase().execute(req.body as RegisterUseCaseDTO);
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }
}
