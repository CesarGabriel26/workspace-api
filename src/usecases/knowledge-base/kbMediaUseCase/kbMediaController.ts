import { NextFunction, Response } from 'express';
import { Readable } from 'stream';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import KbMediaUseCase from './kbMediaUseCase';

async function streamS3Object(
  res: Response,
  s3Object: any,
  contentType: string,
  fileName: string,
  download: boolean,
  cacheControl: string,
) {
  res.setHeader('Content-Type', contentType);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', cacheControl);
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

  if (s3Object.ContentLength !== undefined) {
    res.setHeader('Content-Length', String(s3Object.ContentLength));
  }
  if (s3Object.ContentRange) {
    res.setHeader('Content-Range', s3Object.ContentRange);
  }
  if (download) {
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
}

export default class KbMediaController {
  private readonly useCase = new KbMediaUseCase();

  uploadMedia = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const result = await this.useCase.uploadMedia(req.file, req.body?.documentId, req.auth!);
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  };

  serveMedia = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { media, s3Object } = await this.useCase.serveMedia(
        String(req.params.mediaId),
        req.auth,
        req.header('range'),
      );
      await streamS3Object(
        res,
        s3Object,
        s3Object.ContentType || media.mimeType || 'application/octet-stream',
        media.fileName,
        req.query.download === '1' || req.query.download === 'true',
        'private, max-age=86400',
      );
    } catch (error) {
      next(error);
    }
  };

  uploadAttachment = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const created = await this.useCase.uploadAttachment(
        String(req.params.id),
        req.file,
        req.auth!,
      );
      res.status(201).json(created);
    } catch (error) {
      next(error);
    }
  };

  deleteAttachment = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      await this.useCase.deleteAttachment(
        String(req.params.id),
        String(req.params.attachmentId),
        req.auth!,
      );
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  };

  downloadAttachment = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { attachment, s3Object } = await this.useCase.downloadAttachment(
        String(req.params.attachmentId),
        req.auth,
        req.header('range'),
      );
      const inline = req.query.inline === '1' || req.query.inline === 'true';
      await streamS3Object(
        res,
        s3Object,
        s3Object.ContentType || attachment.mimeType || 'application/octet-stream',
        attachment.fileName,
        !inline,
        'private, max-age=3600',
      );
    } catch (error) {
      next(error);
    }
  };
}
