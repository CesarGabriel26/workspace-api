import { NextFunction, Request, Response } from 'express';
import SummarizeConversationUseCase from './summarizeConversationUseCase';
import { SummarizeConversationDTO } from './summarizeConversationUseCaseDTO';

export default class SummarizeConversationController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await new SummarizeConversationUseCase().execute(
        req.body as SummarizeConversationDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
