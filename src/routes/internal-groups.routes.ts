import { Router } from 'express';
import { Readable } from 'stream';
import {
  AuthenticatedRequest,
  authMiddleware,
  optionalAuthMiddleware,
} from '../middleware/auth.middleware';
import { httpError } from '../utils/http-error.util';
import { mediaUploadMiddleware } from '../utils/media.util';
import InternalGroupsUseCase, {
  InternalGroupActor,
} from '../usecases/internal-groups/internalGroupsUseCase';

const router = Router();
const useCase = new InternalGroupsUseCase();

function getActor(req: AuthenticatedRequest): InternalGroupActor {
  if (!req.auth) {
    throw httpError(401, 'Autenticação obrigatória.', 'UNAUTHORIZED');
  }
  return {
    userId: req.auth.userId,
    username: req.auth.username,
    department: req.auth.department,
    role: req.auth.role,
  };
}

function p(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) || '';
}

// Mídia aceita ?token= para <img>/<video>/<audio>
router.get('/messages/:messageId/media', optionalAuthMiddleware, async (req: AuthenticatedRequest, res, next) => {
  try {
    const actor = getActor(req);
    const { fileName, s3Object } = await useCase.getMessageMedia(
      actor,
      p(req.params.messageId),
      req.headers.range,
    );
    if (s3Object.ContentType) res.setHeader('Content-Type', s3Object.ContentType);
    if (s3Object.ContentLength !== undefined) res.setHeader('Content-Length', String(s3Object.ContentLength));
    if (s3Object.ContentRange) res.setHeader('Content-Range', s3Object.ContentRange);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(fileName)}"`);
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.status(s3Object.ContentRange ? 206 : 200);
    (s3Object.Body as Readable).pipe(res);
  } catch (err) {
    next(err);
  }
});

router.use(authMiddleware);

router.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const actor = getActor(req);
    res.json(await useCase.listGroups(actor.userId, actor.role === 'admin'));
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const actor = getActor(req);
    res.status(201).json(await useCase.createGroup(actor, req.body || {}));
  } catch (err) {
    next(err);
  }
});

router.patch('/:groupId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const actor = getActor(req);
    res.json(await useCase.updateGroup(actor, p(req.params.groupId), req.body || {}));
  } catch (err) {
    next(err);
  }
});

router.post('/:groupId/channels', async (req: AuthenticatedRequest, res, next) => {
  try {
    const actor = getActor(req);
    res.status(201).json(await useCase.createChannel(actor, p(req.params.groupId), req.body || {}));
  } catch (err) {
    next(err);
  }
});

router.patch('/:groupId/channels/:channelId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const actor = getActor(req);
    res.json(
      await useCase.updateChannel(
        actor,
        p(req.params.groupId),
        p(req.params.channelId),
        req.body || {},
      ),
    );
  } catch (err) {
    next(err);
  }
});

router.get('/messages/search', async (req: AuthenticatedRequest, res, next) => {
  try {
    const actor = getActor(req);
    const q = String(req.query.q || '').trim();
    if (!q) {
      res.status(400).json({ message: 'Informe o termo de busca.' });
      return;
    }
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 25));
    const groupId = typeof req.query.groupId === 'string' ? req.query.groupId : undefined;
    const channelId = typeof req.query.channelId === 'string' ? req.query.channelId : undefined;
    res.json(await useCase.searchMessages(actor, { q, groupId, channelId, page, pageSize }));
  } catch (err) {
    next(err);
  }
});

router.get('/channels/:channelId/messages', async (req: AuthenticatedRequest, res, next) => {
  try {
    const actor = getActor(req);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 40));
    const before = typeof req.query.before === 'string' ? req.query.before : undefined;
    res.json(await useCase.listMessages(actor, p(req.params.channelId), { limit, before }));
  } catch (err) {
    next(err);
  }
});

router.get('/channels/:channelId/pinned', async (req: AuthenticatedRequest, res, next) => {
  try {
    const actor = getActor(req);
    res.json(await useCase.listPinnedMessages(actor, p(req.params.channelId)));
  } catch (err) {
    next(err);
  }
});

router.post(
  '/channels/:channelId/messages',
  mediaUploadMiddleware.single('file'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const actor = getActor(req);
      const body = req.body || {};
      const created = await useCase.sendMessage(
        actor,
        p(req.params.channelId),
        {
          body: body.body,
          type: body.type,
          replyToMessageId: body.replyToMessageId,
          tempMessageId: body.tempMessageId,
          ptt: body.ptt === 'true' || body.ptt === true,
          width: body.width ? Number(body.width) : undefined,
          height: body.height ? Number(body.height) : undefined,
        },
        req.file,
      );
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  },
);

router.post('/channels/:channelId/read', async (req: AuthenticatedRequest, res, next) => {
  try {
    const actor = getActor(req);
    res.json(await useCase.markChannelRead(actor, p(req.params.channelId)));
  } catch (err) {
    next(err);
  }
});

router.patch('/messages/:messageId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const actor = getActor(req);
    res.json(await useCase.editMessage(actor, p(req.params.messageId), req.body?.body));
  } catch (err) {
    next(err);
  }
});

router.delete('/messages/:messageId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const actor = getActor(req);
    res.json(await useCase.deleteMessage(actor, p(req.params.messageId)));
  } catch (err) {
    next(err);
  }
});

router.post('/messages/:messageId/pin', async (req: AuthenticatedRequest, res, next) => {
  try {
    const actor = getActor(req);
    res.json(await useCase.togglePin(actor, p(req.params.messageId)));
  } catch (err) {
    next(err);
  }
});

export default router;
