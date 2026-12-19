import { NextFunction, Request, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import ListTasksUseCase from './listTasksUseCase';
import { ListTasksUseCaseDTO } from './listTasksUseCaseDTO';

export default class ListTasksController {
  async handle(req: Request, res: Response, next: NextFunction) {
    try {
      const authenticatedReq = req as AuthenticatedRequest;
      // Até existir uma política explícita para supervisores, a consulta fica limitada ao usuário autenticado.
      const dto = { ...req.query, assignedToId: authenticatedReq.auth!.userId } as unknown as ListTasksUseCaseDTO;
      const result = await new ListTasksUseCase().execute(dto);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
