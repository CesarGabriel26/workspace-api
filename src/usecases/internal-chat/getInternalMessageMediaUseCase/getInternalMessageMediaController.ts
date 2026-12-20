import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import { getInternalChatActor } from '../internalChat.helpers';
import GetInternalMessageMediaUseCase from './getInternalMessageMediaUseCase';

export default class GetInternalMessageMediaController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const media = await new GetInternalMessageMediaUseCase().execute(
        getInternalChatActor(req),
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
