import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import CreateAllowedUserUseCase from './createAllowedUserUseCase';
import { CreateAllowedUserDTO } from './createAllowedUserUseCaseDTO';

export default class CreateAllowedUserController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new CreateAllowedUserUseCase().execute(
        req.body as CreateAllowedUserDTO,
        req.auth!.username,
      );
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }
}
