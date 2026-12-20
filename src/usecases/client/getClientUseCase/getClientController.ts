import { NextFunction, Request, Response } from 'express';
import GetClientUseCase from './getClientUseCase';

export default class GetClientController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await new GetClientUseCase().execute(String(req.params.clientId));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
