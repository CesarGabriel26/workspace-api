import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import ManageInternalChatUseCase, { InternalChatActor } from './manageInternalChatUseCase';
import {
  CreateGroupDTO,
  EditInternalMessageDTO,
  SendInternalMessageDTO,
  StartDirectChatDTO,
  UpdateGroupDTO,
} from './manageInternalChatUseCaseDTO';

function getActor(req: AuthenticatedRequest): InternalChatActor {
  return {
    userId: req.auth!.userId,
    username: req.auth!.username,
    department: req.auth!.department,
  };
}

export default class ManageInternalChatController {
  async listChats(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ManageInternalChatUseCase().listChats(getActor(req));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async startDirect(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ManageInternalChatUseCase().startDirectChat(
        getActor(req),
        req.body as StartDirectChatDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async createGroup(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ManageInternalChatUseCase().createGroup(
        getActor(req),
        req.body as CreateGroupDTO,
      );
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }

  async updateGroup(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ManageInternalChatUseCase().updateGroup(
        getActor(req),
        String(req.params.chatId),
        req.body as UpdateGroupDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async listMessages(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const limit = Number(req.query.limit) || 40;
      const before = typeof req.query.before === 'string' ? req.query.before : undefined;
      const result = await new ManageInternalChatUseCase().listMessages(
        getActor(req),
        String(req.params.chatId),
        limit,
        before,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async sendMessage(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ManageInternalChatUseCase().sendMessage(
        getActor(req),
        String(req.params.chatId),
        req.body as SendInternalMessageDTO,
        req.file,
      );
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }

  async editMessage(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ManageInternalChatUseCase().editMessage(
        getActor(req),
        String(req.params.messageId),
        req.body as EditInternalMessageDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async deleteMessage(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ManageInternalChatUseCase().deleteMessage(
        getActor(req),
        String(req.params.messageId),
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async markAsRead(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ManageInternalChatUseCase().markAsRead(
        getActor(req),
        String(req.params.chatId),
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async getMedia(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const media = await new ManageInternalChatUseCase().getMedia(
        getActor(req),
        String(req.params.messageId),
      );
      res.setHeader('Content-Type', media.contentType);
      res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(media.fileName)}"`);
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.status(200).send(media.buffer);
    } catch (error) {
      next(error);
    }
  }
}
