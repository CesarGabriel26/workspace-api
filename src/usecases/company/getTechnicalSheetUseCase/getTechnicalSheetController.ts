import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import GetTechnicalSheetUseCase from './getTechnicalSheetUseCase';

export default class GetTechnicalSheetController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new GetTechnicalSheetUseCase().execute(String(req.params.companyId));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
