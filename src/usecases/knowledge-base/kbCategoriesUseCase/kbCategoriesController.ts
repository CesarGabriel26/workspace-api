import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import KbCategoriesUseCase from './kbCategoriesUseCase';

export default class KbCategoriesController {
  private readonly useCase = new KbCategoriesUseCase();

  list = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const rawPublicOnly = req.query.publicOnly as unknown;
      const publicOnly = rawPublicOnly === true || rawPublicOnly === '1' || rawPublicOnly === 'true';
      const items = await this.useCase.list(publicOnly ? undefined : req.auth);
      res.status(200).json(items);
    } catch (error) {
      next(error);
    }
  };

  create = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const created = await this.useCase.create(req.body);
      res.status(201).json(created);
    } catch (error) {
      next(error);
    }
  };

  update = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const updated = await this.useCase.update(String(req.params.id), req.body);
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  };

  remove = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      await this.useCase.remove(String(req.params.id));
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  };
}
