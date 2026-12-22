import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import KbAdminArticlesUseCase from './kbAdminArticlesUseCase';

export default class KbAdminArticlesController {
  private readonly useCase = new KbAdminArticlesUseCase();

  list = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const items = await this.useCase.list(req.query as any, req.auth!);
      res.status(200).json(items);
    } catch (error) {
      next(error);
    }
  };

  getById = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const article = await this.useCase.getById(String(req.params.id), req.auth!);
      res.status(200).json(article);
    } catch (error) {
      next(error);
    }
  };

  listRevisions = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const revisions = await this.useCase.listRevisions(String(req.params.id), req.auth!);
      res.status(200).json(revisions);
    } catch (error) {
      next(error);
    }
  };

  create = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const article = await this.useCase.create(req.body, req.auth!);
      res.status(201).json(article);
    } catch (error) {
      next(error);
    }
  };

  update = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const article = await this.useCase.update(String(req.params.id), req.body, req.auth!);
      res.status(200).json(article);
    } catch (error) {
      next(error);
    }
  };

  updatePermissions = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const article = await this.useCase.updatePermissions(String(req.params.id), req.body, req.auth!);
      res.status(200).json(article);
    } catch (error) {
      next(error);
    }
  };

  publish = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const article = await this.useCase.publish(String(req.params.id), req.auth!);
      res.status(200).json(article);
    } catch (error) {
      next(error);
    }
  };

  revoke = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const article = await this.useCase.revoke(String(req.params.id), req.body, req.auth!);
      res.status(200).json(article);
    } catch (error) {
      next(error);
    }
  };

  createRevision = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const revision = await this.useCase.createRevision(String(req.params.id), req.auth!);
      res.status(201).json(revision);
    } catch (error: any) {
      if (error?.code === 'KB_DRAFT_EXISTS' && error?.draftId) {
        res.status(409).json({
          message: error.message,
          error: error.message,
          code: error.code,
          id: error.draftId,
        });
        return;
      }
      next(error);
    }
  };

  discard = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      await this.useCase.discard(String(req.params.id), req.auth!);
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  };
}
