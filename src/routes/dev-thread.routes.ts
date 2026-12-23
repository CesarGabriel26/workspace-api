import { Router } from 'express';
import multer from 'multer';
import { Readable } from 'stream';
import {
  AuthenticatedRequest,
  authMiddleware,
  optionalAuthMiddleware,
} from '../middleware/auth.middleware';
import DevThreadUseCase from '../usecases/dev-workflow/devThreadUseCase';

const router = Router();
const useCase = new DevThreadUseCase();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 30 * 1024 * 1024 },
});

// Download / visualização de anexos embutidos no Quill aceita Bearer header ou ?token=
router.get(
  '/:threadId/attachments/:attachmentId',
  optionalAuthMiddleware,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      if (!req.auth) {
        res.status(401).json({ message: 'Token de acesso necessário', code: 'NO_TOKEN' });
        return;
      }
      const { attachment, s3Object } = await useCase.downloadAttachment(
        String(req.params.threadId),
        String(req.params.attachmentId),
      );
      const mime = attachment.mimeType || 'application/octet-stream';
      const isInline = mime.startsWith('image/') || mime === 'application/pdf';
      res.setHeader('Content-Type', mime);
      res.setHeader(
        'Content-Disposition',
        `${isInline ? 'inline' : 'attachment'}; filename="${encodeURIComponent(attachment.fileName)}"`,
      );
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      const body = s3Object.Body as any;
      if (body && typeof (body as Readable).pipe === 'function') {
        (body as Readable).pipe(res);
      } else if (body && typeof body.transformToByteArray === 'function') {
        res.end(Buffer.from(await body.transformToByteArray()));
      } else {
        res.end();
      }
    } catch (err) {
      next(err);
    }
  },
);

router.use(authMiddleware);

router.get('/:threadId/comments', async (req, res, next) => {
  try {
    const comments = await useCase.listComments(String(req.params.threadId));
    res.json(comments);
  } catch (err) {
    next(err);
  }
});

router.post('/:threadId/comments', async (req: AuthenticatedRequest, res, next) => {
  try {
    const mentions = Array.isArray(req.body?.mentions)
      ? req.body.mentions.filter((id: unknown): id is string => typeof id === 'string')
      : undefined;
    const created = await useCase.addComment(
      String(req.params.threadId),
      req.body?.comment,
      { userId: req.auth!.userId, username: req.auth!.username },
      req.body?.sourceRequestId,
      mentions,
    );
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.get('/:threadId/attachments', async (req, res, next) => {
  try {
    const list = await useCase.listAttachments(String(req.params.threadId));
    res.json(list);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/:threadId/attachments',
  upload.single('file'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const created = await useCase.uploadAttachment(String(req.params.threadId), req.file, {
        userId: req.auth!.userId,
        username: req.auth!.username,
      });
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  },
);

router.delete('/:threadId/attachments/:attachmentId', async (req, res, next) => {
  try {
    await useCase.deleteAttachment(String(req.params.threadId), String(req.params.attachmentId));
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

export default router;
