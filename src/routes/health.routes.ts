import { Router } from 'express';
import { createHealthHandler } from '@sunnysoft/sdk/express';
import { getDatabaseHealthStatus } from '../infra/database';
import { getStorageHealthStatus } from '../infra/storage';

const router = Router();

router.get(
  '/',
  createHealthHandler({
    service: 'sunny-workspace-api',
    dependencies: [
      {
        name: 'postgres',
        critical: true,
        timeoutMs: 3000,
        check: getDatabaseHealthStatus,
      },
      {
        name: 'storage',
        critical: false,
        timeoutMs: 3000,
        check: getStorageHealthStatus,
      },
    ],
  }),
);

export default router;
