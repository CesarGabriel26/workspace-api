import { Router } from 'express';
import { AuthenticatedRequest, authMiddleware } from '../middleware/auth.middleware';
import ReleasePackageUseCase from '../usecases/releases/releasePackageUseCase';

const router = Router();
const useCase = new ReleasePackageUseCase();

router.use(authMiddleware);

router.get('/', async (req, res, next) => {
  try {
    const items = await useCase.listPackages({
      systemId: typeof req.query.systemId === 'string' ? req.query.systemId : undefined,
      availability: typeof req.query.availability === 'string' ? req.query.availability : undefined,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
    });
    res.json(items);
  } catch (err) {
    next(err);
  }
});

router.get('/simulate/:systemId', async (req, res, next) => {
  try {
    const result = await useCase.simulatePackage(String(req.params.systemId));
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const detail = await useCase.getPackageDetail(String(req.params.id));
    res.json(detail);
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const created = await useCase.createPackage(req.body || {}, {
      userId: req.auth!.userId,
      username: req.auth!.username,
    });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const updated = await useCase.updatePackage(String(req.params.id), req.body || {});
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/impacted-clients', async (req, res, next) => {
  try {
    res.json(await useCase.listImpactedClients(String(req.params.id)));
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    await useCase.deletePackage(String(req.params.id));
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

export default router;
