import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import TechnicalSheetUseCase from './technicalSheetUseCase';
import { UpdateTechnicalSheetDTO } from './technicalSheetUseCaseDTO';

export default class TechnicalSheetController {
  async get(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new TechnicalSheetUseCase().get(String(req.params.companyId));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async update(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new TechnicalSheetUseCase().update(
        String(req.params.companyId),
        req.body as UpdateTechnicalSheetDTO,
        req.auth!.userId,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async deactivate(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new TechnicalSheetUseCase().deactivate(String(req.params.companyId));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
