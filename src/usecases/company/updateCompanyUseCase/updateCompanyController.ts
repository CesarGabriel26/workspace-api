import { NextFunction, Request, Response } from 'express';
import UpdateCompanyUseCase from './updateCompanyUseCase';
import { UpdateCompanyUseCaseDTO } from './updateCompanyUseCaseDTO';

export default class UpdateCompanyController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const dto = { ...req.params, ...req.body } as UpdateCompanyUseCaseDTO;
      const result = await new UpdateCompanyUseCase().execute(dto);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
