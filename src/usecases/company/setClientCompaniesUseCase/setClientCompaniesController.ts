import { NextFunction, Request, Response } from 'express';
import SetClientCompaniesUseCase from './setClientCompaniesUseCase';
import { SetClientCompaniesUseCaseDTO } from './setClientCompaniesUseCaseDTO';

export default class SetClientCompaniesController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const dto = { ...req.params, ...req.body } as SetClientCompaniesUseCaseDTO;
      const result = await new SetClientCompaniesUseCase().execute(dto);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
