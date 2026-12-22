import { Router } from 'express';
import multer from 'multer';
import { Readable } from 'stream';
import { AuthenticatedRequest, authMiddleware } from '../middleware/auth.middleware';
import SystemUseCase from '../usecases/releases/systemUseCase';

const router = Router();
const useCase = new SystemUseCase();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 250 * 1024 * 1024 }, // até 250MB para executáveis/instaladores
});

router.use(authMiddleware);

router.get('/', async (req, res, next) => {
  try {
    const items = await useCase.listSystems({
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      availability: typeof req.query.availability === 'string' ? req.query.availability : undefined,
      includeInactive: req.query.includeInactive === '1' || req.query.includeInactive === 'true',
    });
    res.json(items);
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const created = await useCase.createSystem(req.body || {});
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const updated = await useCase.updateSystem(String(req.params.id), req.body || {});
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const result = await useCase.deleteSystem(String(req.params.id));
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// ---------- Versões (MAJOR.MINOR.PATCH.BUILD) ----------

router.get('/:id/versions', async (req, res, next) => {
  try {
    const items = await useCase.listVersions(
      String(req.params.id),
      typeof req.query.availability === 'string' ? req.query.availability : undefined,
    );
    res.json(items);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/versions', async (req: AuthenticatedRequest, res, next) => {
  try {
    const created = await useCase.createVersion(String(req.params.id), req.body || {}, {
      userId: req.auth!.userId,
      username: req.auth!.username,
    });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.put('/:id/versions/:versionId', async (req, res, next) => {
  try {
    const updated = await useCase.updateVersion(
      String(req.params.id),
      String(req.params.versionId),
      req.body || {},
    );
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id/versions/:versionId', async (req, res, next) => {
  try {
    await useCase.deleteVersion(String(req.params.id), String(req.params.versionId));
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

router.post(
  '/:id/versions/:versionId/artifact',
  upload.single('file'),
  async (req, res, next) => {
    try {
      const updated = await useCase.uploadVersionArtifact(
        String(req.params.id),
        String(req.params.versionId),
        req.file,
      );
      res.json(updated);
    } catch (err) {
      next(err);
    }
  },
);

router.get('/:id/versions/:versionId/artifact', async (req, res, next) => {
  try {
    const { version, s3Object } = await useCase.downloadVersionArtifact(
      String(req.params.id),
      String(req.params.versionId),
    );
    res.setHeader('Content-Type', version.artifactMimeType || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(version.artifactFileName || 'artifact')}"`,
    );
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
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
});

export default router;
