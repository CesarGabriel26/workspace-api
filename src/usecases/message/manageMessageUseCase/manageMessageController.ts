import { NextFunction, Response } from 'express';
import { Readable } from 'stream';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import ManageMessageUseCase from './manageMessageUseCase';
import { EditMessageDTO, SearchMessagesDTO, SendMessageDTO } from './manageMessageUseCaseDTO';

export default class ManageMessageController {
  async send(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const auth = req.auth!;
      const result = await new ManageMessageUseCase().send(
        req.body as SendMessageDTO,
        { userId: auth.userId, username: auth.username, user: auth.user },
        req.file,
      );
      res.status(result.duplicate ? 200 : 201).json(result);
    } catch (error) {
      next(error);
    }
  }

  async edit(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ManageMessageUseCase().edit(
        String(req.params.messageId),
        req.body as EditMessageDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async remove(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ManageMessageUseCase().remove(String(req.params.messageId));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async search(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new ManageMessageUseCase().search(
        req.query as unknown as SearchMessagesDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async getMedia(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const presigned = req.query.mode === 'presigned';
      const download = req.query.download === '1' || req.query.download === 'true';
      const range = req.header('range');

      const result = await new ManageMessageUseCase().resolveMedia(
        String(req.params.messageId),
        range,
        presigned,
      );

      if (result.mode === 'presigned') {
        res.status(200).json({ url: result.url });
        return;
      }

      const { s3Object, message } = result;
      const contentType = s3Object.ContentType || message.mimeType || 'application/octet-stream';
      res.setHeader('Content-Type', contentType);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');

      if (s3Object.ContentLength !== undefined) {
        res.setHeader('Content-Length', String(s3Object.ContentLength));
      }
      if (s3Object.ContentRange) {
        res.setHeader('Content-Range', s3Object.ContentRange);
      }
      if (download) {
        const fileName = message.fileName || `arquivo-${message.id}`;
        res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileName)}"`);
      }

      res.status(s3Object.ContentRange ? 206 : 200);

      const body = s3Object.Body;
      if (body && typeof (body as Readable).pipe === 'function') {
        (body as Readable).pipe(res);
      } else if (body && typeof (body as any).transformToByteArray === 'function') {
        const bytes = await (body as any).transformToByteArray();
        res.end(Buffer.from(bytes));
      } else {
        res.end();
      }
    } catch (error) {
      next(error);
    }
  }
}
