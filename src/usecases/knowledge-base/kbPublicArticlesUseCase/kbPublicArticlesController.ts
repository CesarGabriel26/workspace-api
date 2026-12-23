import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import KbPublicArticlesUseCase from './kbPublicArticlesUseCase';

function isTruthyQueryFlag(value: unknown): boolean {
  return value === true || value === '1' || value === 'true';
}

export default class KbPublicArticlesController {
  private readonly useCase = new KbPublicArticlesUseCase();

  search = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const publicOnly = isTruthyQueryFlag(req.query.publicOnly);
      const result = await this.useCase.search(
        {
          q: String(req.query.q || ''),
          category: String(req.query.category || ''),
          page: Number(req.query.page || 1),
          limit: Number(req.query.limit || 20),
        },
        publicOnly ? undefined : req.auth,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  getBySlug = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const publicOnly = isTruthyQueryFlag(req.query.publicOnly);
      const result = await this.useCase.getBySlug(
        String(req.params.slug),
        publicOnly ? undefined : req.auth,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };
}
