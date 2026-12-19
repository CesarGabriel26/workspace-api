import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import ManageChannelUseCase from './manageChannelUseCase';
import { CreateChannelDTO, UpdateChannelDTO } from './manageChannelUseCaseDTO';

export default class ManageChannelController {
  async get(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ManageChannelUseCase().get(String(req.params.channelId));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async create(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ManageChannelUseCase().create(req.body as CreateChannelDTO);
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }

  async update(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ManageChannelUseCase().update(
        String(req.params.channelId),
        req.body as UpdateChannelDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async rotateSecret(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ManageChannelUseCase().rotateWebchatSecret(String(req.params.channelId));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}
