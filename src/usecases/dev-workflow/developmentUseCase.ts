import { getPool, getRepository } from '@raymondfox/lite-orm';
import {
  Development,
  DevelopmentStatus,
  DevItemType,
  DevPriority,
  DevRelationType,
  SystemEntity,
  User,
} from '../../entities';
import {
  DEV_STATUS_LABELS,
  DONE_DEV_STATUSES,
  VALID_DEV_STATUSES,
} from '../../constants/dev-workflow.constants';
import { socketEmitter } from '../../services/realtime/socket-emitter.service';
import { workNotifications } from '../../services/work-notifications.service';
import { httpError } from '../../utils/http-error.util';
import { isUuid } from '../releases/systemUseCase';
import {
  addDevelopmentChecklistItem,
  addDevelopmentRelation,
  cleanupOrphanDevThreadAttachments,
  deleteDevelopmentChecklistItem,
  removeDevelopmentRelation,
  updateDevelopmentChecklistItem,
} from './development-extras.service';
import { nextDevCode } from './devRequestUseCase';
import DevThreadUseCase, { DevActor } from './devThreadUseCase';

export { VALID_DEV_STATUSES };

const DONE_STATUSES = DONE_DEV_STATUSES;
const STATUS_LABELS = DEV_STATUS_LABELS;
const VALID_TYPES: DevItemType[] = ['bug', 'improvement', 'legislative'];
const VALID_PRIORITIES: DevPriority[] = ['low', 'medium', 'high', 'urgent'];

export default class DevelopmentUseCase {
  private readonly threads = new DevThreadUseCase();

  async list(
    filters?: {
      systemId?: string;
      assignedToId?: string;
      targetPackageId?: string;
      type?: string;
      priority?: string;
      search?: string;
      watchedOnly?: boolean;
    },
    viewerUserId?: string,
  ) {
    const db = getPool();
    const params: unknown[] = [];
    const where: string[] = [];

    if (filters?.systemId && isUuid(filters.systemId)) {
      params.push(filters.systemId);
      where.push(`d.system_id = $${params.length}::uuid`);
    }
    if (filters?.assignedToId && isUuid(filters.assignedToId)) {
      params.push(filters.assignedToId);
      where.push(`d.assigned_to_id = $${params.length}::uuid`);
    }
    if (filters?.targetPackageId && isUuid(filters.targetPackageId)) {
      params.push(filters.targetPackageId);
      where.push(`d.target_package_id = $${params.length}::uuid`);
    }
    if (filters?.type && VALID_TYPES.includes(filters.type as DevItemType)) {
      params.push(filters.type);
      where.push(`d.type = $${params.length}`);
    }
    if (filters?.priority && VALID_PRIORITIES.includes(filters.priority as DevPriority)) {
      params.push(filters.priority);
      where.push(`d.priority = $${params.length}`);
    }
    if (filters?.search?.trim()) {
      params.push(`%${filters.search.trim()}%`);
      where.push(
        `(d.dev_code ILIKE $${params.length} OR d.title ILIKE $${params.length} OR d.description ILIKE $${params.length} OR s.name ILIKE $${params.length} OR d.assigned_to_name ILIKE $${params.length})`,
      );
    }
    if (filters?.watchedOnly && viewerUserId && isUuid(viewerUserId)) {
      params.push(viewerUserId);
      where.push(
        `EXISTS (SELECT 1 FROM work_item_watchers w WHERE w.entity_type = 'development' AND w.entity_id = d.id AND w.user_id = $${params.length}::uuid)`,
      );
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const [rowsRes, relRes, subRes, watchersMap] = await Promise.all([
      db.query(
        `SELECT
           d.id,
           d.dev_code AS "devCode",
           d.thread_id AS "threadId",
           d.parent_id AS "parentId",
           pd.dev_code AS "parentDevCode",
           pd.title AS "parentTitle",
           d.is_blocking_parent AS "isBlockingParent",
           d.title,
           d.description,
           d.type,
           d.priority,
           d.status,
           d.position,
           d.system_id AS "systemId",
           s.name AS "systemName",
           s.color AS "systemColor",
           d.module_name AS "moduleName",
           d.target_package_id AS "targetPackageId",
           rp.package_number AS "targetPackageNumber",
           rp.title AS "targetPackageTitle",
           d.target_system_version_id AS "targetSystemVersionId",
           sv.version_string AS "targetVersionString",
           d.assigned_to_id AS "assignedToId",
           d.assigned_to_name AS "assignedToName",
           d.created_by_id AS "createdById",
           d.created_by_name AS "createdByName",
           d.branch_name AS "branchName",
           d.pr_url AS "prUrl",
           d.due_date AS "dueDate",
           d.started_at AS "startedAt",
           d.completed_at AS "completedAt",
           d.labels,
           d.created_at AS "createdAt",
           d.updated_at AS "updatedAt",
           (SELECT COUNT(DISTINCT COALESCE(dr.company_id::text, dr.client_id::text, dr.id::text))::int
            FROM dev_requests dr WHERE dr.development_id = d.id) AS "clientsCount",
           (SELECT COUNT(*)::int FROM dev_requests dr WHERE dr.development_id = d.id) AS "requestsCount",
           (SELECT COUNT(*)::int FROM dev_comments dc WHERE dc.thread_id = d.thread_id AND dc.type = 'comment') AS "commentsCount",
           (SELECT COUNT(*)::int FROM dev_attachments da WHERE da.thread_id = d.thread_id) AS "attachmentsCount",
           (SELECT COUNT(*)::int FROM dev_checklist_items ci WHERE ci.development_id = d.id) AS "checklistTotal",
           (SELECT COUNT(*)::int FROM dev_checklist_items ci WHERE ci.development_id = d.id AND ci.completed = TRUE) AS "checklistDone"
         FROM developments d
         INNER JOIN systems s ON s.id = d.system_id
         LEFT JOIN developments pd ON pd.id = d.parent_id
         LEFT JOIN release_packages rp ON rp.id = d.target_package_id
         LEFT JOIN system_versions sv ON sv.id = d.target_system_version_id
         ${whereSql}
         ORDER BY d.position ASC, d.updated_at DESC`,
        params,
      ),
      db.query<{
        source_dev_id: string;
        target_dev_id: string;
        relation_type: DevRelationType;
        source_status: DevelopmentStatus;
      }>(
        `SELECT r.source_dev_id, r.target_dev_id, r.relation_type, ds.status AS source_status
         FROM development_relations r
         INNER JOIN developments ds ON ds.id = r.source_dev_id`,
      ),
      db.query<{
        id: string;
        parent_id: string;
        status: DevelopmentStatus;
        is_blocking_parent: boolean;
      }>(
        `SELECT id, parent_id, status, is_blocking_parent
         FROM developments
         WHERE parent_id IS NOT NULL`,
      ),
      workNotifications.getWatchersMap('development'),
    ]);

    // Indexa dependências e subtarefas em O(N) para highlight instantâneo no hover do Kanban
    const blockedByMap = new Map<string, Set<string>>();
    const blocksMap = new Map<string, Set<string>>();
    const relatedMap = new Map<string, Set<string>>();
    const subtasksMap = new Map<string, { ids: string[]; total: number; done: number; blockingOpen: number }>();

    const addTo = (map: Map<string, Set<string>>, key: string, val: string) => {
      let s = map.get(key);
      if (!s) {
        s = new Set<string>();
        map.set(key, s);
      }
      s.add(val);
    };

    for (const rel of relRes.rows) {
      if (rel.relation_type === 'blocks') {
        addTo(blocksMap, rel.source_dev_id, rel.target_dev_id);
        addTo(blockedByMap, rel.target_dev_id, rel.source_dev_id);
      } else {
        addTo(relatedMap, rel.source_dev_id, rel.target_dev_id);
        addTo(relatedMap, rel.target_dev_id, rel.source_dev_id);
      }
    }

    for (const sub of subRes.rows) {
      let entry = subtasksMap.get(sub.parent_id);
      if (!entry) {
        entry = { ids: [], total: 0, done: 0, blockingOpen: 0 };
        subtasksMap.set(sub.parent_id, entry);
      }
      entry.ids.push(sub.id);
      entry.total += 1;
      if (DONE_STATUSES.has(sub.status)) {
        entry.done += 1;
      } else if (sub.is_blocking_parent) {
        entry.blockingOpen += 1;
      }
    }

    return rowsRes.rows.map((row) => {
      const sub = subtasksMap.get(row.id) || { ids: [], total: 0, done: 0, blockingOpen: 0 };
      const watcherIds = watchersMap.get(row.id) || [];
      return {
        ...row,
        subtasksTotal: sub.total,
        subtasksDone: sub.done,
        subtasksBlockingOpen: sub.blockingOpen,
        subtaskIds: sub.ids,
        blockedByIds: Array.from(blockedByMap.get(row.id) || []),
        blocksIds: Array.from(blocksMap.get(row.id) || []),
        relatedIds: Array.from(relatedMap.get(row.id) || []),
        watcherIds,
        watchersCount: watcherIds.length,
        isWatching: viewerUserId ? watcherIds.includes(viewerUserId) : false,
      };
    });
  }

  async getById(id: string, viewerUserId?: string) {
    const list = await this.list(undefined, viewerUserId);
    const base = list.find((item) => item.id === id);
    if (!base) throw httpError(404, 'Demanda de desenvolvimento não encontrada.', 'DEV_NOT_FOUND');

    const db = getPool();
    const [subtasksRes, relationsRes, checklistRes, requestsRes, watchers, activities] =
      await Promise.all([
      db.query(
        `SELECT
           d.id,
           d.dev_code AS "devCode",
           d.title,
           d.status,
           d.priority,
           d.is_blocking_parent AS "isBlockingParent",
           s.name AS "systemName",
           d.assigned_to_name AS "assignedToName"
         FROM developments d
         INNER JOIN systems s ON s.id = d.system_id
         WHERE d.parent_id = $1::uuid
         ORDER BY d.created_at ASC`,
        [id],
      ),
      db.query(
        `SELECT
           r.id,
           r.source_dev_id AS "sourceDevId",
           r.target_dev_id AS "targetDevId",
           r.relation_type AS "relationType",
           CASE WHEN r.source_dev_id = $1::uuid THEN 'outgoing' ELSE 'incoming' END AS "direction",
           other_d.id AS "otherDevId",
           other_d.dev_code AS "otherDevCode",
           other_d.title AS "otherTitle",
           other_d.status AS "otherStatus",
           s.name AS "otherSystemName",
           other_d.assigned_to_name AS "otherAssignedToName"
         FROM development_relations r
         INNER JOIN developments other_d
           ON other_d.id = CASE WHEN r.source_dev_id = $1::uuid THEN r.target_dev_id ELSE r.source_dev_id END
         INNER JOIN systems s ON s.id = other_d.system_id
         WHERE r.source_dev_id = $1::uuid OR r.target_dev_id = $1::uuid
         ORDER BY r.created_at ASC`,
        [id],
      ),
      db.query(
        `SELECT
           id,
           development_id AS "developmentId",
           label,
           completed,
           position,
           completed_by_name AS "completedByName",
           completed_at AS "completedAt"
         FROM dev_checklist_items
         WHERE development_id = $1::uuid
         ORDER BY position ASC, created_at ASC`,
        [id],
      ),
      db.query(
        `SELECT
           dr.id,
           dr.request_code AS "requestCode",
           dr.title,
           dr.status,
           COALESCE(c.trade_name, c.name, dr.company_name) AS "companyName",
           dr.ticket_id AS "ticketId",
           t.code AS "ticketCode",
           cl.name AS "clientName",
           dr.created_at AS "createdAt"
         FROM dev_requests dr
         LEFT JOIN companies c ON c.id = dr.company_id
         LEFT JOIN tickets t ON t.id = dr.ticket_id
         LEFT JOIN clients cl ON cl.id = dr.client_id
         WHERE dr.development_id = $1::uuid
         ORDER BY dr.created_at DESC`,
        [id],
      ),
      workNotifications.listWatchers('development', id),
      workNotifications.listActivities('development', id, 40),
    ]);

    return {
      ...base,
      subtasks: subtasksRes.rows,
      relations: relationsRes.rows,
      checklist: checklistRes.rows,
      linkedRequests: requestsRes.rows,
      watchers,
      activities,
      watchersCount: watchers.length,
      isWatching: viewerUserId ? watchers.some((w) => w.id === viewerUserId) : base.isWatching,
    };
  }

  async toggleWatch(id: string, userId: string, desiredState?: boolean) {
    const existing = await getRepository(Development).findById(id);
    if (!existing) throw httpError(404, 'Demanda não encontrada.', 'DEV_NOT_FOUND');
    const result = await workNotifications.toggleWatcher('development', id, userId, desiredState);
    socketEmitter.emitToTickets('dev:updated', { developmentId: id });
    return result;
  }

  async create(
    input: {
      title: string;
      description?: string;
      type?: DevItemType;
      priority?: DevPriority;
      status?: DevelopmentStatus;
      systemId: string;
      moduleName?: string;
      parentId?: string | null;
      isBlockingParent?: boolean;
      assignedToId?: string | null;
      targetPackageId?: string | null;
      targetSystemVersionId?: string | null;
      branchName?: string;
      prUrl?: string;
      dueDate?: string | null;
      labels?: string[];
    },
    actor: DevActor,
  ) {
    const title = (input.title || '').trim();
    if (!title) throw httpError(400, 'Título da demanda é obrigatório.', 'TITLE_REQUIRED');
    if (!input.systemId || !isUuid(input.systemId)) {
      throw httpError(400, 'Selecione o sistema da demanda.', 'SYSTEM_REQUIRED');
    }

    const system = await getRepository(SystemEntity).findById(input.systemId);
    if (!system) throw httpError(404, 'Sistema não encontrado.', 'SYSTEM_NOT_FOUND');

    let parentDev: Development | null = null;
    if (input.parentId && isUuid(input.parentId)) {
      parentDev = await getRepository(Development).findById(input.parentId);
      if (!parentDev) throw httpError(404, 'Demanda pai não encontrada.', 'PARENT_DEV_NOT_FOUND');
    }

    const assignee =
      input.assignedToId && isUuid(input.assignedToId)
        ? await getRepository(User).findById(input.assignedToId)
        : null;

    const status: DevelopmentStatus = VALID_DEV_STATUSES.includes(input.status as DevelopmentStatus)
      ? (input.status as DevelopmentStatus)
      : 'backlog';

    const maxPosRes = await getPool().query<{ maxPos: number }>(
      `SELECT COALESCE(MAX(position), -1)::int AS "maxPos" FROM developments WHERE status = $1`,
      [status],
    );

    const threadId = await this.threads.createThread();
    const devCode = await nextDevCode();

    const created = await getRepository(Development).insert({
      devCode,
      threadId,
      parentId: parentDev?.id ?? null,
      isBlockingParent: input.isBlockingParent !== undefined ? Boolean(input.isBlockingParent) : true,
      title,
      description: (input.description || '').trim(),
      type: VALID_TYPES.includes(input.type as DevItemType) ? (input.type as DevItemType) : 'improvement',
      priority: VALID_PRIORITIES.includes(input.priority as DevPriority)
        ? (input.priority as DevPriority)
        : 'medium',
      status,
      position: (maxPosRes.rows[0]?.maxPos ?? -1) + 1,
      systemId: system.id,
      moduleName: (input.moduleName || '').trim(),
      targetPackageId:
        input.targetPackageId && isUuid(input.targetPackageId) ? input.targetPackageId : null,
      targetSystemVersionId:
        input.targetSystemVersionId && isUuid(input.targetSystemVersionId)
          ? input.targetSystemVersionId
          : null,
      assignedToId: assignee?.id ?? null,
      assignedToName: assignee?.username ?? '',
      createdById: actor.userId,
      createdByName: actor.username,
      branchName: (input.branchName || '').trim(),
      prUrl: (input.prUrl || '').trim(),
      dueDate: input.dueDate || null,
      startedAt: status === 'em_progresso' ? new Date() : null,
      completedAt: DONE_STATUSES.has(status) ? new Date() : null,
      labels: Array.isArray(input.labels) ? input.labels.filter(Boolean) : [],
    });

    await this.threads.addSystemEvent(
      threadId,
      parentDev
        ? `Subtarefa ${devCode} criada por ${actor.username} vinculada à demanda pai ${parentDev.devCode}.`
        : `Demanda ${devCode} criada por ${actor.username}.`,
      actor,
    );

    // Inscreve automaticamente criador e responsável como seguidores
    await workNotifications.addWatcher('development', created.id, actor.userId);
    if (assignee?.id) {
      await workNotifications.addWatcher('development', created.id, assignee.id);
    }

    await workNotifications.recordActivityAndNotify({
      entityType: 'development',
      entityId: created.id,
      actionType: 'created',
      actorId: actor.userId,
      actorName: actor.username,
      message: parentDev
        ? `Criou subtarefa dependente de ${parentDev.devCode} em "${STATUS_LABELS[status]}"`
        : `Criou o cartão na lista ${STATUS_LABELS[status]}`,
      cardCode: created.devCode,
      cardTitle: created.title,
      boardLabel: 'Desenvolvimento',
      listLabel: STATUS_LABELS[status],
      startedAt: created.startedAt || created.createdAt,
      extraRecipientIds: [assignee?.id],
    });

    if (parentDev) {
      await this.threads.addSystemEvent(
        parentDev.threadId,
        `${actor.username} abriu a subtarefa dependente ${devCode} ("${created.title}").`,
        actor,
      );
      await workNotifications.recordActivityAndNotify({
        entityType: 'development',
        entityId: parentDev.id,
        actionType: 'subtask_created',
        actorId: actor.userId,
        actorName: actor.username,
        message: `Abriu a subtarefa ${created.devCode}: "${created.title}"`,
        cardCode: parentDev.devCode,
        cardTitle: parentDev.title,
        boardLabel: 'Desenvolvimento',
        listLabel: STATUS_LABELS[parentDev.status],
        startedAt: parentDev.startedAt || parentDev.createdAt,
        extraRecipientIds: [parentDev.assignedToId, parentDev.createdById],
      });
    }

    socketEmitter.emitToTickets('dev:updated', { developmentId: created.id });
    return this.getById(created.id, actor.userId);
  }

  async update(
    id: string,
    input: Partial<{
      title: string;
      description: string;
      type: DevItemType;
      priority: DevPriority;
      status: DevelopmentStatus;
      systemId: string;
      moduleName: string;
      isBlockingParent: boolean;
      assignedToId: string | null;
      targetPackageId: string | null;
      targetSystemVersionId: string | null;
      branchName: string;
      prUrl: string;
      dueDate: string | null;
      labels: string[];
    }>,
    actor: DevActor,
  ) {
    const repo = getRepository(Development);
    const existing = await repo.findById(id);
    if (!existing) throw httpError(404, 'Demanda não encontrada.', 'DEV_NOT_FOUND');

    const patch: Record<string, unknown> = {};
    if (input.title !== undefined && input.title.trim()) patch.title = input.title.trim();
    if (input.description !== undefined) patch.description = input.description.trim();
    if (input.type !== undefined && VALID_TYPES.includes(input.type)) patch.type = input.type;
    if (input.priority !== undefined && VALID_PRIORITIES.includes(input.priority)) {
      patch.priority = input.priority;
    }
    if (input.systemId !== undefined && isUuid(input.systemId)) patch.systemId = input.systemId;
    if (input.moduleName !== undefined) patch.moduleName = input.moduleName.trim();
    if (input.isBlockingParent !== undefined) patch.isBlockingParent = Boolean(input.isBlockingParent);
    if (input.branchName !== undefined) patch.branchName = input.branchName.trim();
    if (input.prUrl !== undefined) patch.prUrl = input.prUrl.trim();
    if (input.dueDate !== undefined) patch.dueDate = input.dueDate || null;
    if (input.labels !== undefined && Array.isArray(input.labels)) patch.labels = input.labels;
    if (input.targetPackageId !== undefined) {
      patch.targetPackageId =
        input.targetPackageId && isUuid(input.targetPackageId) ? input.targetPackageId : null;
    }
    if (input.targetSystemVersionId !== undefined) {
      patch.targetSystemVersionId =
        input.targetSystemVersionId && isUuid(input.targetSystemVersionId)
          ? input.targetSystemVersionId
          : null;
    }

    if (input.assignedToId !== undefined) {
      if (input.assignedToId && isUuid(input.assignedToId)) {
        const u = await getRepository(User).findById(input.assignedToId);
        patch.assignedToId = u?.id ?? null;
        patch.assignedToName = u?.username ?? '';
      } else {
        patch.assignedToId = null;
        patch.assignedToName = '';
      }
    }

    const statusChanged =
      input.status !== undefined &&
      VALID_DEV_STATUSES.includes(input.status) &&
      input.status !== existing.status;

    if (statusChanged && input.status) {
      patch.status = input.status;
      if (input.status === 'em_progresso' && !existing.startedAt) patch.startedAt = new Date();
      if (DONE_STATUSES.has(input.status) && !existing.completedAt) patch.completedAt = new Date();
    }

    if (Object.keys(patch).length > 0) {
      await repo.update({ id }, patch);
    }

    // Se a descrição HTML foi atualizada, limpa anexos da thread que não são mais referenciados na descrição
    if (typeof patch.description === 'string') {
      await cleanupOrphanDevThreadAttachments(
        this.threads,
        existing.threadId,
        patch.description,
      ).catch(() => undefined);
    }

    const effectiveStatus = (statusChanged && input.status ? input.status : existing.status) as DevelopmentStatus;
    const effectiveTitle = typeof patch.title === 'string' ? patch.title : existing.title;
    const assigneeChanged =
      patch.assignedToId !== undefined && patch.assignedToId !== existing.assignedToId;

    if (assigneeChanged && typeof patch.assignedToId === 'string' && patch.assignedToId) {
      await workNotifications.addWatcher('development', existing.id, patch.assignedToId);
    }

    if (statusChanged && input.status) {
      await this.afterStatusChanged(existing, input.status, actor);
    } else if (assigneeChanged) {
      const nextName = String(patch.assignedToName || '').trim();
      await workNotifications.recordActivityAndNotify({
        entityType: 'development',
        entityId: existing.id,
        actionType: 'assigned',
        actorId: actor.userId,
        actorName: actor.username,
        message: nextName ? `Atribuiu o cartão a ${nextName}` : 'Removeu o responsável do cartão',
        cardCode: existing.devCode,
        cardTitle: effectiveTitle,
        boardLabel: 'Desenvolvimento',
        listLabel: STATUS_LABELS[effectiveStatus],
        startedAt: existing.startedAt || existing.createdAt,
        extraRecipientIds: [
          existing.assignedToId,
          typeof patch.assignedToId === 'string' ? patch.assignedToId : null,
          existing.createdById,
        ],
      });
    } else if (patch.dueDate !== undefined || patch.targetPackageId !== undefined || patch.priority !== undefined) {
      const details: string[] = [];
      if (patch.priority !== undefined) details.push(`prioridade para ${String(patch.priority)}`);
      if (patch.dueDate !== undefined) details.push(patch.dueDate ? `prazo para ${String(patch.dueDate).slice(0, 10)}` : 'removeu o prazo');
      if (patch.targetPackageId !== undefined) details.push(patch.targetPackageId ? 'vinculou a um pacote de versão' : 'removeu o pacote destino');
      await workNotifications.recordActivityAndNotify({
        entityType: 'development',
        entityId: existing.id,
        actionType: 'updated',
        actorId: actor.userId,
        actorName: actor.username,
        message: `Atualizou ${details.join(', ')}`,
        cardCode: existing.devCode,
        cardTitle: effectiveTitle,
        boardLabel: 'Desenvolvimento',
        listLabel: STATUS_LABELS[effectiveStatus],
        startedAt: existing.startedAt || existing.createdAt,
        extraRecipientIds: [existing.assignedToId, existing.createdById],
      });
    }

    socketEmitter.emitToTickets('dev:updated', { developmentId: id });
    return this.getById(id, actor.userId);
  }

  async move(
    id: string,
    toStatus: DevelopmentStatus,
    toPosition: number,
    actor: DevActor,
  ) {
    if (!VALID_DEV_STATUSES.includes(toStatus)) {
      throw httpError(400, 'Coluna de destino inválida.', 'INVALID_STATUS');
    }
    const repo = getRepository(Development);
    const existing = await repo.findById(id);
    if (!existing) throw httpError(404, 'Demanda não encontrada.', 'DEV_NOT_FOUND');

    const statusChanged = existing.status !== toStatus;
    const patch: Record<string, unknown> = {
      status: toStatus,
      position: Math.max(0, Math.floor(Number(toPosition) || 0)),
    };
    if (toStatus === 'em_progresso' && !existing.startedAt) patch.startedAt = new Date();
    if (DONE_STATUSES.has(toStatus) && !existing.completedAt) patch.completedAt = new Date();

    await repo.update({ id }, patch);

    if (statusChanged) {
      await this.afterStatusChanged(existing, toStatus, actor);
    }

    socketEmitter.emitToTickets('dev:updated', { developmentId: id, status: toStatus });
    return this.getById(id, actor.userId);
  }

  private async afterStatusChanged(
    existing: Development,
    nextStatus: DevelopmentStatus,
    actor: DevActor,
  ) {
    await this.threads.addSystemEvent(
      existing.threadId,
      `${actor.username} moveu ${existing.devCode} de "${STATUS_LABELS[existing.status]}" para "${STATUS_LABELS[nextStatus]}".`,
      actor,
    );

    await workNotifications.recordActivityAndNotify({
      entityType: 'development',
      entityId: existing.id,
      actionType: 'status_changed',
      actorId: actor.userId,
      actorName: actor.username,
      message: `Movido para a lista ${STATUS_LABELS[nextStatus]}`,
      cardCode: existing.devCode,
      cardTitle: existing.title,
      boardLabel: 'Desenvolvimento',
      listLabel: STATUS_LABELS[nextStatus],
      startedAt: existing.startedAt || existing.createdAt,
      metadata: {
        fromStatus: existing.status,
        toStatus: nextStatus,
        fromLabel: STATUS_LABELS[existing.status],
        toLabel: STATUS_LABELS[nextStatus],
      },
      extraRecipientIds: [existing.assignedToId, existing.createdById],
    });

    // Sincroniza solicitações vinculadas quando a demanda entra/sai de produção
    const db = getPool();
    if (DONE_STATUSES.has(nextStatus)) {
      await db.query(
        `UPDATE dev_requests SET status = 'concluida' WHERE development_id = $1::uuid AND status = 'aprovada'`,
        [existing.id],
      );
    } else if (DONE_STATUSES.has(existing.status)) {
      await db.query(
        `UPDATE dev_requests SET status = 'aprovada' WHERE development_id = $1::uuid AND status = 'concluida'`,
        [existing.id],
      );
    }
    socketEmitter.emitToTickets('dev-request:updated', { developmentId: existing.id });
  }

  // ---------- Relações Jira (blocks / relates_to / duplicates) ----------

  async addRelation(
    devId: string,
    input: { targetDevId: string; relationType: DevRelationType; direction?: 'outgoing' | 'incoming' },
    actor: DevActor,
  ) {
    await addDevelopmentRelation(devId, input, actor);
    return this.getById(devId);
  }

  async removeRelation(devId: string, relationId: string) {
    await removeDevelopmentRelation(devId, relationId);
    return this.getById(devId);
  }

  // ---------- Checklist / Critérios de aceite ----------

  async addChecklistItem(devId: string, label: string) {
    return addDevelopmentChecklistItem(devId, label);
  }

  async updateChecklistItem(
    devId: string,
    itemId: string,
    patch: { completed?: boolean; label?: string },
    actor: DevActor,
  ) {
    return updateDevelopmentChecklistItem(devId, itemId, patch, actor);
  }

  async deleteChecklistItem(devId: string, itemId: string) {
    await deleteDevelopmentChecklistItem(devId, itemId);
  }
}
