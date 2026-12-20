import { NextFunction, Request, Response } from 'express';
import CreateClientUseCase from './createClientUseCase';
import { CreateClientDTO } from './createClientUseCaseDTO';

export default class CreateClientController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await new CreateClientUseCase().execute(req.body as CreateClientDTO);
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }
}
