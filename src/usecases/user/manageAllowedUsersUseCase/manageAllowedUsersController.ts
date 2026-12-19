import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import ManageAllowedUsersUseCase from './manageAllowedUsersUseCase';
import {
  CreateAllowedUserDTO,
  TogglePasswordResetDTO,
  UpdateAllowedUserDTO,
} from './manageAllowedUsersUseCaseDTO';

export default class ManageAllowedUsersController {
  async list(_req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ManageAllowedUsersUseCase().list();
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async create(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ManageAllowedUsersUseCase().create(
        req.body as CreateAllowedUserDTO,
        req.auth!.username,
      );
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }

  async update(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ManageAllowedUsersUseCase().update(
        String(req.params.userId),
        req.body as UpdateAllowedUserDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async deactivate(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ManageAllowedUsersUseCase().deactivate(String(req.params.userId));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async togglePasswordReset(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ManageAllowedUsersUseCase().togglePasswordReset(
        String(req.params.userId),
        req.body as TogglePasswordResetDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
