import { connectDatabase, disconnectDatabase, executeMigrations } from '../infra/database';
import logger from '../logger';

const log = logger.scope('MigrateCLI');

async function main() {
  try {
    await connectDatabase();
    const result = await executeMigrations();
    log.success(
      `Processo finalizado. Aplicadas: ${result.applied.length} | Ignoradas: ${result.skipped.length}`,
    );
  } catch (error: any) {
    log.fatal(`Erro ao executar migrations: ${error?.message || String(error)}`, {
      stack: error?.stack,
    });
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}

main();
