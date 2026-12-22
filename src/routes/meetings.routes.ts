import { Router } from 'express';
import multer from 'multer';
import { Readable } from 'stream';
import {
  AuthenticatedRequest,
  authMiddleware,
  optionalAuthMiddleware,
} from '../middleware/auth.middleware';
import MeetingsUseCase, { MeetingActionType } from '../usecases/meetings/meetingsUseCase';

const router = Router();
const useCase = new MeetingsUseCase();
const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 150 * 1024 * 1024 }, // até ~150 MB (~4-5h de áudio Opus!)
});

const toActor = (req: AuthenticatedRequest) => req.auth!;

// Streaming de áudio suporta ?token= e Range requests para seek instantâneo por timestamp
router.get(
  '/:id/audio',
  optionalAuthMiddleware,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      if (!req.auth) {
        res.status(401).json({ message: 'Token de acesso necessário', code: 'NO_TOKEN' });
        return;
      }
      const range = req.header('Range') || undefined;
      const { fileName, mimeType, s3Object } = await useCase.getAudioStream(
        String(req.params.id),
        req.auth.userId,
        range,
      );

      res.setHeader('Content-Type', mimeType);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(fileName)}"`);
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      if (s3Object.ContentLength !== undefined) {
        res.setHeader('Content-Length', String(s3Object.ContentLength));
      }
      if (s3Object.ContentRange) {
        res.setHeader('Content-Range', s3Object.ContentRange);
        res.status(206);
      }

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

router.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const items = await useCase.list(req.auth!.userId, {
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
    });
    res.json(items);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    res.json(await useCase.getById(String(req.params.id), req.auth!.userId));
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  audioUpload.single('audio'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const created = await useCase.createFromAudio(
        {
          title: req.body?.title,
          agenda: req.body?.agenda,
          companyId: req.body?.companyId || null,
          systemId: req.body?.systemId || null,
          durationSeconds: Number(req.body?.durationSeconds) || 0,
          deleteAudioAfterProcessing:
            req.body?.deleteAudioAfterProcessing === 'true' ||
            req.body?.deleteAudioAfterProcessing === true,
          visibility: req.body?.visibility === 'private' ? 'private' : 'team',
        },
        req.file,
        toActor(req),
      );
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  },
);

router.patch('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    res.json(await useCase.updateMeta(String(req.params.id), req.body || {}, toActor(req)));
  } catch (err) {
    next(err);
  }
});

router.post('/:id/reprocess', async (req: AuthenticatedRequest, res, next) => {
  try {
    res.json(await useCase.reprocess(String(req.params.id), toActor(req), req.body || {}));
  } catch (err) {
    next(err);
  }
});

router.delete('/:id/audio', async (req: AuthenticatedRequest, res, next) => {
  try {
    res.json(await useCase.deleteAudioOnly(String(req.params.id), toActor(req)));
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    res.json(await useCase.remove(String(req.params.id), toActor(req)));
  } catch (err) {
    next(err);
  }
});

router.post('/:id/action-items/:itemId/convert', async (req: AuthenticatedRequest, res, next) => {
  try {
    const rawType = String(req.body?.targetType || 'task');
    const targetType: MeetingActionType =
      rawType === 'dev_request' || rawType === 'kb_article' ? rawType : 'task';
    const result = await useCase.convertActionItem(
      String(req.params.id),
      String(req.params.itemId),
      targetType,
      req.body || {},
      toActor(req),
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/action-items/:itemId/dismiss', async (req: AuthenticatedRequest, res, next) => {
  try {
    res.json(
      await useCase.dismissActionItem(
        String(req.params.id),
        String(req.params.itemId),
        toActor(req),
      ),
    );
  } catch (err) {
    next(err);
  }
});

export default router;
