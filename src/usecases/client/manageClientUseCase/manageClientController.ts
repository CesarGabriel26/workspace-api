import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import ManageClientUseCase from './manageClientUseCase';
import { CreateClientDTO, MergeClientsDTO, UpdateClientDTO } from './manageClientUseCaseDTO';

export default class ManageClientController {
  async get(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ManageClientUseCase().get(String(req.params.clientId));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async create(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ManageClientUseCase().create(req.body as CreateClientDTO);
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }

  async update(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ManageClientUseCase().update(
        String(req.params.clientId),
        req.body as UpdateClientDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async merge(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ManageClientUseCase().merge(
        String(req.params.clientId),
        req.body as MergeClientsDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
