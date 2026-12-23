import { getPool } from '@raymondfox/lite-orm';

let sequenceEnsured = false;

/**
 * Gera código sequencial curto para tarefas no mesmo padrão das solicitações (SOL-YYYY-NNNN):
 * ex.: TSK-2026-0001
 */
export async function nextTaskCode(): Promise<string> {
  const db = getPool();
  if (!sequenceEnsured) {
    await db.query(`CREATE SEQUENCE IF NOT EXISTS seq_task_code START 1`);
    sequenceEnsured = true;
  }
  const res = await db.query<{ n: string }>(`SELECT nextval('seq_task_code')::text AS n`);
  const num = String(res.rows[0]?.n || Date.now()).padStart(4, '0');
  return `TSK-${new Date().getFullYear()}-${num}`;
}
