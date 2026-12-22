import Joi from 'joi';
import { NextFunction, Request, Response } from 'express';
import { Segments } from '../../../middleware/request-validator.middleware';
import LinkClientToCompanyUseCase from './linkClientToCompanyUseCase';

export const linkClientToCompanySchema = {
  [Segments.PARAMS]: Joi.object({ companyId: Joi.string().uuid().required(), clientId: Joi.string().uuid().required() }).required(),
  [Segments.BODY]: Joi.object({ isPrimary: Joi.boolean().default(false), roleLabel: Joi.string().trim().max(120).allow('', null) }).default({}),
};

export default class LinkClientToCompanyController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const companyId = String(req.params.companyId);
      const clientId = String(req.params.clientId);
      const result = await new LinkClientToCompanyUseCase().execute(companyId, clientId, req.body.isPrimary, req.body.roleLabel);
      res.status(200).json(result);
    } catch (error) { next(error); }
  }
}
