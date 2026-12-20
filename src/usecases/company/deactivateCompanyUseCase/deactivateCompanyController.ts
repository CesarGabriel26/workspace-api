import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import DeactivateCompanyUseCase from './deactivateCompanyUseCase';

export default class DeactivateCompanyController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new DeactivateCompanyUseCase().execute(String(req.params.companyId));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
