import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import UpdateTechnicalSheetUseCase from './updateTechnicalSheetUseCase';
import { UpdateTechnicalSheetDTO } from './updateTechnicalSheetUseCaseDTO';

export default class UpdateTechnicalSheetController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new UpdateTechnicalSheetUseCase().execute(
        String(req.params.companyId),
        req.body as UpdateTechnicalSheetDTO,
        req.auth!.userId,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
