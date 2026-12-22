import { NextFunction, Request, Response } from 'express';
import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';
import { syncCompaniesFromChamados } from '../../../services/chamados-companies.service';

export const syncCompaniesFromChamadosSchema = {
  [Segments.BODY]: Joi.object({
    importMissing: Joi.boolean().default(false),
  }).default({ importMissing: false }),
};

const syncCompaniesFromChamadosController = {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const importMissing = Boolean(req.body?.importMissing);
      const summary = await syncCompaniesFromChamados({ importMissing });
      res.status(200).json(summary);
    } catch (error) {
      next(error);
    }
  },
};

export default syncCompaniesFromChamadosController;
