import { NextFunction, Request, Response } from 'express';
import UpdateClientUseCase from './updateClientUseCase';
import { UpdateClientDTO } from './updateClientUseCaseDTO';

export default class UpdateClientController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await new UpdateClientUseCase().execute(
        String(req.params.clientId),
        req.body as UpdateClientDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
