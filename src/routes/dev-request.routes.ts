import { Router } from 'express';
import { AuthenticatedRequest, authMiddleware } from '../middleware/auth.middleware';
import DevRequestUseCase from '../usecases/dev-workflow/devRequestUseCase';

const router = Router();
const useCase = new DevRequestUseCase();

router.use(authMiddleware);

router.get('/', async (req, res, next) => {
  try {
    const result = await useCase.list({
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      type: typeof req.query.type === 'string' ? req.query.type : undefined,
      priority: typeof req.query.priority === 'string' ? req.query.priority : undefined,
      systemId: typeof req.query.systemId === 'string' ? req.query.systemId : undefined,
      companyId: typeof req.query.companyId === 'string' ? req.query.companyId : undefined,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const item = await useCase.getById(String(req.params.id));
    res.json(item);
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await useCase.create(req.body || {}, {
      userId: req.auth!.userId,
      username: req.auth!.username,
    });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const updated = await useCase.update(String(req.params.id), req.body || {}, {
      userId: req.auth!.userId,
      username: req.auth!.username,
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/approve', async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await useCase.approve(String(req.params.id), req.body || { mode: 'create' }, {
      userId: req.auth!.userId,
      username: req.auth!.username,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/reject', async (req: AuthenticatedRequest, res, next) => {
  try {
    const updated = await useCase.reject(String(req.params.id), req.body?.reason, {
      userId: req.auth!.userId,
      username: req.auth!.username,
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/request-info', async (req: AuthenticatedRequest, res, next) => {
  try {
    const updated = await useCase.requestInfo(String(req.params.id), req.body?.note, {
      userId: req.auth!.userId,
      username: req.auth!.username,
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

export default router;
