import { getPool } from '@raymondfox/lite-orm';
import logger from '../../logger';
import { deleteKbStorageObjectSafe } from '../../utils/kb.util';
import { syncCompaniesFromChamados } from '../chamados-companies.service';
import { workNotifications } from '../work-notifications.service';

const log = logger.scope('Scheduler');

class WorkspaceSchedulerService {
  private timers: Array<ReturnType<typeof setInterval>> = [];
  private started = false;
  private lastRuns: Record<string, string> = {};

  start(): void {
    if (this.started) return;
    if (process.env.SCHEDULER_ENABLED === 'false') {
      log.info('Scheduler desabilitado via SCHEDULER_ENABLED=false.');
      return;
    }
    this.started = true;

    // 1. Varredura de tarefas vencidas (a cada 30 min)
    const overdueTimer = setInterval(() => {
      void this.sweepOverdueTasks();
    }, 30 * 60 * 1000);
    overdueTimer.unref();
    this.timers.push(overdueTimer);

    // 2. Limpeza de mídias órfãs da KB e sessões revogadas antigas (a cada 6 horas)
    const cleanupTimer = setInterval(() => {
      void this.cleanupOrphansAndSessions();
    }, 6 * 60 * 60 * 1000);
    cleanupTimer.unref();
    this.timers.push(cleanupTimer);

    // 3. Sincronização diária de empresas/CNPJ com a API do Chamados (a cada 24 horas)
    const chamadosTimer = setInterval(() => {
      void this.syncChamadosDaily();
    }, 24 * 60 * 60 * 1000);
    chamadosTimer.unref();
    this.timers.push(chamadosTimer);

    // Executa varredura leve inicial 45s após o boot (sem atrasar inicialização)
    const initial = setTimeout(() => {
      void this.sweepOverdueTasks();
      void this.cleanupOrphansAndSessions();
    }, 45_000);
    initial.unref();

    log.info('Workspace Scheduler iniciado (tarefas vencidas 30m · limpeza órfãos 6h · sync Chamados 24h).');
  }

  stop(): void {
    for (const t of this.timers) clearInterval(t);
    this.timers = [];
    this.started = false;
  }

  getStatus() {
    return {
      status: this.started ? ('UP' as const) : ('DOWN' as const),
      lastRuns: this.lastRuns,
    };
  }

  async sweepOverdueTasks(): Promise<number> {
    try {
      const db = getPool();
      const res = await db.query<{
        id: string;
        taskCode: string;
        title: string;
        assignedToId: string | null;
        createdById: string | null;
        createdAt: Date;
      }>(
        `SELECT
           t.id,
           t.task_code AS "taskCode",
           t.title,
           t.assigned_to_id AS "assignedToId",
           t.created_by_id AS "createdById",
           t.created_at AS "createdAt"
         FROM tasks t
         WHERE t.status IN ('Novo', 'Ciência', 'Agendado')
           AND t.scheduled_date IS NOT NULL
           AND t.scheduled_date::date < CURRENT_DATE
           AND NOT EXISTS (
             SELECT 1
             FROM work_item_activities a
             WHERE a.entity_type = 'task'
               AND a.entity_id = t.id
               AND a.action_type = 'overdue'
               AND a.created_at >= t.updated_at
           )`,
      );

      for (const task of res.rows) {
        await workNotifications
          .recordActivityAndNotify({
            entityType: 'task',
            entityId: task.id,
            actionType: 'overdue',
            actorId: null,
            actorName: 'Sistema',
            message: 'Prazo agendado da tarefa venceu (status derivado: Vencido)',
            cardCode: task.taskCode,
            cardTitle: task.title,
            boardLabel: 'Tarefas',
            listLabel: 'Vencido',
            startedAt: task.createdAt,
            extraRecipientIds: [task.assignedToId, task.createdById],
          })
          .catch(() => undefined);
      }

      this.lastRuns['overdueTasks'] = new Date().toISOString();
      if (res.rows.length > 0) {
        log.info(`Notificações de tarefas vencidas disparadas: ${res.rows.length}`);
      }
      return res.rows.length;
    } catch (err: any) {
      log.warn(`Falha na varredura de tarefas vencidas: ${err?.message || String(err)}`);
      return 0;
    }
  }

  async cleanupOrphansAndSessions(): Promise<{ orphanMediaDeleted: number; sessionsDeleted: number }> {
    try {
      const db = getPool();

      const orphanRes = await db.query<{ id: string; storageKey: string }>(
        `SELECT id, storage_key AS "storageKey"
         FROM kb_media
         WHERE document_id IS NULL AND created_at < NOW() - INTERVAL '24 hours'
         LIMIT 100`,
      );

      for (const row of orphanRes.rows) {
        await db.query(`DELETE FROM kb_media WHERE id = $1::uuid`, [row.id]);
        await deleteKbStorageObjectSafe(row.storageKey);
      }

      const sessRes = await db.query(
        `DELETE FROM user_sessions
         WHERE (revoked_at IS NOT NULL AND revoked_at < NOW() - INTERVAL '30 days')
            OR (last_activity < NOW() - INTERVAL '90 days')`,
      );

      this.lastRuns['cleanup'] = new Date().toISOString();
      return {
        orphanMediaDeleted: orphanRes.rows.length,
        sessionsDeleted: sessRes.rowCount ?? 0,
      };
    } catch (err: any) {
      log.warn(`Falha na limpeza periódica: ${err?.message || String(err)}`);
      return { orphanMediaDeleted: 0, sessionsDeleted: 0 };
    }
  }

  async syncChamadosDaily(): Promise<void> {
    try {
      const result = await syncCompaniesFromChamados({ importMissing: false });
      this.lastRuns['chamadosSync'] = new Date().toISOString();
      log.info(
        `Sync diário Chamados: ${result.matched} correspondidas, ${result.updated} atualizadas, ${result.cnpjFilled} novos CNPJs.`,
      );
    } catch (err: any) {
      log.warn(`Falha no sync diário Chamados: ${err?.message || String(err)}`);
    }
  }
}

export const workspaceScheduler = new WorkspaceSchedulerService();
