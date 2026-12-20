import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import UpdateTicketCompanyUseCase from './updateTicketCompanyUseCase';
import { UpdateTicketCompanyDTO } from './updateTicketCompanyUseCaseDTO';

export default class UpdateTicketCompanyController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new UpdateTicketCompanyUseCase().execute(
        String(req.params.ticketId),
        req.body as UpdateTicketCompanyDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
