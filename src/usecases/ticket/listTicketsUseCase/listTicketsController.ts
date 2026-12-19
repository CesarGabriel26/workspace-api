import { NextFunction, Request, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import ListTicketsUseCase from './listTicketsUseCase';
import { ListTicketsUseCaseDTO } from './listTicketsUseCaseDTO';

export default class ListTicketsController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const authenticatedReq = req as AuthenticatedRequest;
      const dto = {
        ...req.query,
        visibleToUserId: authenticatedReq.auth!.userId,
        visibleDepartment: authenticatedReq.auth!.department,
        visibleDepartmentId: authenticatedReq.auth!.user.departmentId ?? null,
      } as unknown as ListTicketsUseCaseDTO;
      const result = await new ListTicketsUseCase().execute(dto);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
