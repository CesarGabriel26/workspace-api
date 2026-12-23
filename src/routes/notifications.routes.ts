import { Router } from 'express';
import { AuthenticatedRequest, authMiddleware } from '../middleware/auth.middleware';
import {
  WORK_ENTITY_TYPES,
  workNotifications,
  WorkEntityType,
} from '../services/work-notifications.service';

const router = Router();

router.use(authMiddleware);

router.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const unreadOnly = req.query.unreadOnly === 'true' || req.query.unreadOnly === '1';
    const limit = Number(req.query.limit) || 40;
    const result = await workNotifications.listUserNotifications(req.auth!.userId, {
      unreadOnly,
      limit,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.patch('/read-all', async (req: AuthenticatedRequest, res, next) => {
  try {
    const updated = await workNotifications.markAllRead(req.auth!.userId);
    res.json({ updated });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/read', async (req: AuthenticatedRequest, res, next) => {
  try {
    const read = req.body?.read !== undefined ? Boolean(req.body.read) : true;
    const item = await workNotifications.markRead(req.auth!.userId, String(req.params.id), read);
    res.json({ item });
  } catch (err) {
    next(err);
  }
});

router.get('/activities/:entityType/:entityId', async (req, res, next) => {
  try {
    const entityType = String(req.params.entityType) as WorkEntityType;
    if (!WORK_ENTITY_TYPES.includes(entityType)) {
      res.status(400).json({ message: 'entityType inválido.' });
      return;
    }
    const limit = Number(req.query.limit) || 20;
    const items = await workNotifications.listActivities(
      entityType,
      String(req.params.entityId),
      limit,
    );
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

export default router;
