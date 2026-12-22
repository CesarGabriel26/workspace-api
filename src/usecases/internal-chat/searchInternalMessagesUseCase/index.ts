import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import SearchInternalMessagesUseCase from './searchInternalMessagesUseCase';
import {
  SearchInternalMessagesDTO,
  searchInternalMessagesSchema,
} from './searchInternalMessagesUseCaseDTO';

export { searchInternalMessagesSchema };

class SearchInternalMessagesController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.auth!.userId;
      const dto = req.query as unknown as SearchInternalMessagesDTO;
      const result = await new SearchInternalMessagesUseCase().execute(userId, dto);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}

export default new SearchInternalMessagesController();
