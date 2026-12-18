import path from 'path';
import {
  initDatabase,
  closeDatabase,
  checkDatabaseHealth,
  runMigrations,
  PgDatabase,
} from '@raymondfox/lite-orm';
import { env } from '../config/env';
import logger from '../logger';
import '../entities';

const log = logger.scope('Database');

export const MIGRATIONS_DIR = path.resolve(process.cwd(), 'infra', 'pg', 'migrations');

let dbInstance: PgDatabase | null = null;

export async function connectDatabase(): Promise<PgDatabase> {
  if (dbInstance) {
    return dbInstance;
  }

  dbInstance = initDatabase({
    host: env.pg.host,
    port: env.pg.port,
    user: env.pg.user,
    password: env.pg.password,
    database: env.pg.database,
    max: env.pg.max,
    ssl: env.pg.ssl ? { rejectUnauthorized: false } : false,
  });

  await dbInstance.verifyConnection();
  log.success(`Conectado ao PostgreSQL em ${env.pg.host}:${env.pg.port}/${env.pg.database}`);

  return dbInstance;
}

export async function executeMigrations(): Promise<{ applied: string[]; skipped: string[] }> {
  const result = await runMigrations({
    migrationsDir: MIGRATIONS_DIR,
  });

  if (result.applied.length > 0) {
    log.success(`Migrations aplicadas (${result.applied.length}): ${result.applied.join(', ')}`);
  } else {
    log.info(`Nenhuma migration pendente (${result.skipped.length} já aplicadas)`);
  }

  return result;
}

export async function disconnectDatabase(): Promise<void> {
  if (!dbInstance) return;
  await closeDatabase();
  dbInstance = null;
  log.info('Pool PostgreSQL encerrado');
}

export async function getDatabaseHealthStatus() {
  const health = await checkDatabaseHealth();
  return {
    status: health.connected ? ('UP' as const) : ('DOWN' as const),
    latencyMs: health.responseTimeMs,
    error: health.connected ? undefined : String(health.error || health.message),
  };
}
