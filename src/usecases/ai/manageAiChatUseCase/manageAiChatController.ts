import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import ManageAiChatUseCase from './manageAiChatUseCase';

export class ManageAiChatController {
  private readonly useCase = new ManageAiChatUseCase();

  async history(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try { res.json(await this.useCase.history(req.auth!.userId)); } catch (error) { next(error); }
  }
  async send(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try { res.json(await this.useCase.send(req.auth!.userId, req.body)); } catch (error) { next(error); }
  }
  async clear(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try { res.json(await this.useCase.clear(req.auth!.userId)); } catch (error) { next(error); }
  }
}
