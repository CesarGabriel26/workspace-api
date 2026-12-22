import { Router } from 'express';
import { createHealthHandler } from '@sunnysoft/sdk/express';
import { getPool } from '@raymondfox/lite-orm';
import { env } from '../config/env';
import { getDatabaseHealthStatus } from '../infra/database';
import { getStorageHealthStatus } from '../infra/storage';
import { whatsappChannelManager } from '../services/channels/whatsapp/whatsapp-channel.manager';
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
          const res = await getPool().query<{ id: string; type: string }>(
            `SELECT id, type
             FROM channels
             WHERE is_active = TRUE`,
          );
          const waStatuses = new Map(
            whatsappChannelManager.getAllStatuses().map((s) => [s.channelId, s.status]),
          );
          const whatsappChannels = res.rows.filter((c) => c.type === 'whatsapp');
          const connectedWhatsapp = whatsappChannels.filter(
            (c) => waStatuses.get(c.id) === 'connected',
          ).length;

          return {
            status: 'UP' as const,
            details: {
              activeChannels: res.rows.length,
              whatsappChannels: whatsappChannels.length,
              connectedWhatsapp,
            },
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
