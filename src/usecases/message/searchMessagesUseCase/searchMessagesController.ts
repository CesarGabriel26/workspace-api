import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import SearchMessagesUseCase from './searchMessagesUseCase';
import { SearchMessagesDTO } from './searchMessagesUseCaseDTO';

export default class SearchMessagesController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new SearchMessagesUseCase().execute(
        req.query as unknown as SearchMessagesDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
