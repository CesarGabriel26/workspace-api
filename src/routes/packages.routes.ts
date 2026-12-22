import { Router } from 'express';
import { AuthenticatedRequest, optionalAuthMiddleware } from '../middleware/auth.middleware';
import { createRateLimiter } from '../middleware/rate-limit.middleware';
import ReleasePackageUseCase from '../usecases/releases/releasePackageUseCase';

const router = Router();
const useCase = new ReleasePackageUseCase();
const packagesRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 120,
  keyPrefix: 'packages',
});

/**
 * GET /packages/latest?id=<systemId|legacyId|code>
 * Retorna exclusivamente o pacote mais recente com availability = 'production'.
 */
router.get('/latest', packagesRateLimiter, async (req, res, next) => {
  try {
    const systemParam =
      typeof req.query.id === 'string'
        ? req.query.id
        : typeof req.query.systemId === 'string'
          ? req.query.systemId
          : undefined;
    const latest = await useCase.getLatestProductionPackage(systemParam);
    if (!latest) {
      res.status(404).json(null);
      return;
    }
    if (req.query.full === '1' || req.query.full === 'true' || req.query.format === 'json') {
      res.json(latest);
      return;
    }
    // Compatível com o retorno numérico do Chamados legado
    res.json(latest.packageNumber);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /packages/:oldPackId/:newPackId
 * - old === new -> pacote completo recente
 * - old < new   -> atualização incremental (scripts entre old e new + binários de new)
 * Somente availability = 'production' é liberado sem autenticação.
 */
router.get(
  '/:oldPackId/:newPackId',
  packagesRateLimiter,
  optionalAuthMiddleware,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const oldPackId = Number(req.params.oldPackId);
      const newPackId = Number(req.params.newPackId);
      const { buffer, fileName } = await useCase.buildOrGetPackageZip(
        oldPackId,
        newPackId,
        Boolean(req.auth),
      );
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.setHeader('Content-Length', String(buffer.length));
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.status(200).end(buffer);
    } catch (err) {
      next(err);
    }
  },
);

export default router;
