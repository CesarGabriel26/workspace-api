import { NextFunction, Request, Response } from 'express';
import ValidateAllowedEmailUseCase from './validateAllowedEmailUseCase';

export default class ValidateAllowedEmailController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await new ValidateAllowedEmailUseCase().execute(String(req.params.email));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
