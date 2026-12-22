import { Router } from 'express';
import { createHealthHandler } from '@sunnysoft/sdk/express';
import { getPool } from '@raymondfox/lite-orm';
import { env } from '../config/env';
import { getDatabaseHealthStatus } from '../infra/database';
import { getStorageHealthStatus } from '../infra/storage';
import { workspaceScheduler } from '../services/scheduler/workspace-scheduler.service';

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
      {
        name: 'channels',
        critical: false,
        timeoutMs: 3000,
        check: async () => {
          const res = await getPool().query<{ total: string; connected: string }>(
            `SELECT
               COUNT(*)::text AS total,
               COUNT(*) FILTER (WHERE status = 'connected')::text AS connected
             FROM channels
             WHERE is_active = TRUE`,
          );
          const total = Number(res.rows[0]?.total || 0);
          const connected = Number(res.rows[0]?.connected || 0);
          return {
            status: 'UP' as const,
            details: { activeChannels: total, connectedChannels: connected },
          };
        },
      },
      {
        name: 'ai',
        critical: false,
        timeoutMs: 1000,
        check: async () => ({
          status: env.ai.apiKey ? ('UP' as const) : ('DOWN' as const),
          details: {
            llmConfigured: Boolean(env.ai.apiKey),
            llmModel: env.ai.model,
            sttConfigured: Boolean(env.ai.sttApiKey),
            sttModel: env.ai.sttModel,
          },
        }),
      },
      {
        name: 'scheduler',
        critical: false,
        timeoutMs: 1000,
        check: async () => workspaceScheduler.getStatus(),
      },
    ],
  }),
);

export default router;
