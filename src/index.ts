import { createServer } from 'http';
import { getPool } from '@raymondfox/lite-orm';
import { env } from './config/env';
import logger from './logger';
import { connectDatabase, disconnectDatabase, executeMigrations } from './infra/database';
import { ensureStorageBucket } from './infra/storage';
import { createApp } from './app';
import { createSocket, stopPresenceSweep } from './socket';
import { channelDispatcher } from './services/channels/channel-dispatcher.service';
import { whatsappChannelManager } from './services/channels/whatsapp/whatsapp-channel.manager';
import { workspaceScheduler } from './services/scheduler/workspace-scheduler.service';

const log = logger.scope('Bootstrap');

async function startServer() {
  try {
    await connectDatabase();

    if (env.pg.runMigrationsOnStartup) {
      await executeMigrations();
    }

    await getPool()
      .query(
        `UPDATE users
         SET is_online = FALSE, user_status = 'offline'
         WHERE is_online = TRUE OR user_status <> 'offline'`,
      )
      .catch((err) =>
        log.warn(`Falha ao resetar presença inicial dos usuários: ${err?.message || String(err)}`),
      );

    if (env.storage.enabled) {
      try {
        await ensureStorageBucket();
      } catch (storageError: any) {
        log.warn(`Object Storage indisponível na inicialização (API seguirá em modo degradado): ${storageError?.message || String(storageError)}`);
      }
    }

    // Registra adaptadores de canal disponíveis
    channelDispatcher.register(whatsappChannelManager);

    const app = createApp();
    const server = createServer(app);

    const socket = createSocket(server);

    server.listen(env.port, '0.0.0.0', () => {
      log.success(`Sunny Workspace API rodando em http://0.0.0.0:${env.port} (${env.nodeEnv})`);
      workspaceScheduler.start();
      whatsappChannelManager.startAutoConnectChannels().catch((err) => {
        log.warn(`Erro ao inicializar auto-connect WhatsApp: ${err?.message || String(err)}`);
      });
    });

    const shutdown = async (signal: string) => {
      log.warn(`Sinal ${signal} recebido. Encerrando servidor...`);

      server.close(async () => {
        try {
          workspaceScheduler.stop();
          stopPresenceSweep();
          await whatsappChannelManager.shutdownAll();
          if (typeof (socket as any).stop === 'function') {
            (socket as any).stop();
          }
          await disconnectDatabase();
          log.info('Encerramento concluído com sucesso.');
          process.exit(0);
        } catch (err: any) {
          log.error(`Erro durante encerramento: ${err?.message || String(err)}`);
          process.exit(1);
        }
      });

      setTimeout(() => {
        log.error('Timeout no graceful shutdown. Forçando encerramento.');
        process.exit(1);
      }, 10_000).unref();
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (error: any) {
    log.fatal(`Falha crítica ao iniciar o servidor: ${error?.message || String(error)}`, {
      stack: error?.stack,
    });
    process.exit(1);
  }
}

process.on('uncaughtException', (error) => {
  logger.fatal(`[Process] Exceção não tratada: ${error.message}`, { stack: error.stack });
});

process.on('unhandledRejection', (reason) => {
  const err = reason instanceof Error ? { message: reason.message, stack: reason.stack } : { message: String(reason) };
  logger.error(`[Process] Promise rejeitada não tratada: ${err.message}`, err);
});

startServer();
