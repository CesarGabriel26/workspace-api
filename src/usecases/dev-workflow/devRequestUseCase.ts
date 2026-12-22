import { getPool, getRepository } from '@raymondfox/lite-orm';
import {
  Company,
  Development,
  DevelopmentStatus,
  DevItemType,
  DevPriority,
  DevRequest,
  DevRequestStatus,
  Message,
  SystemEntity,
  Ticket,
  User,
} from '../../entities';
import { socketEmitter } from '../../services/realtime/socket-emitter.service';
import { httpError } from '../../utils/http-error.util';
import { isUuid } from '../releases/systemUseCase';
import DevThreadUseCase, { DevActor } from './devThreadUseCase';

const VALID_TYPES: DevItemType[] = ['bug', 'improvement', 'legislative'];
const VALID_PRIORITIES: DevPriority[] = ['low', 'medium', 'high', 'urgent'];
const VALID_REQ_STATUSES: DevRequestStatus[] = [
  'nova',
  'em_analise',
  'aguardando_cliente',
  'aprovada',
  'recusada',
  'concluida',
];

async function nextRequestCode(): Promise<string> {
  const res = await getPool().query<{ n: string }>(`SELECT nextval('seq_dev_request_code')::text AS n`);
  const num = String(res.rows[0]?.n || Date.now()).padStart(4, '0');
  return `SOL-${new Date().getFullYear()}-${num}`;
}

export async function nextDevCode(): Promise<string> {
  const res = await getPool().query<{ n: string }>(`SELECT nextval('seq_dev_code')::text AS n`);
  const num = String(res.rows[0]?.n || Date.now()).padStart(4, '0');
  return `DEM-${num}`;
}

export default class DevRequestUseCase {
  private readonly threads = new DevThreadUseCase();

  async list(filters?: {
    status?: string;
    type?: string;
    priority?: string;
    systemId?: string;
    companyId?: string;
    search?: string;
  }) {
    const db = getPool();
    const params: unknown[] = [];
    const where: string[] = [];

    if (filters?.status && VALID_REQ_STATUSES.includes(filters.status as DevRequestStatus)) {
      params.push(filters.status);
      where.push(`dr.status = $${params.length}`);
    }
    if (filters?.type && VALID_TYPES.includes(filters.type as DevItemType)) {
      params.push(filters.type);
      where.push(`dr.type = $${params.length}`);
    }
    if (filters?.priority && VALID_PRIORITIES.includes(filters.priority as DevPriority)) {
      params.push(filters.priority);
      where.push(`dr.priority = $${params.length}`);
    }
    if (filters?.systemId && isUuid(filters.systemId)) {
      params.push(filters.systemId);
      where.push(`dr.system_id = $${params.length}::uuid`);
    }
    if (filters?.companyId && isUuid(filters.companyId)) {
      params.push(filters.companyId);
      where.push(`dr.company_id = $${params.length}::uuid`);
    }
    if (filters?.search?.trim()) {
      params.push(`%${filters.search.trim()}%`);
      where.push(
        `(dr.request_code ILIKE $${params.length} OR dr.title ILIKE $${params.length} OR dr.description ILIKE $${params.length} OR COALESCE(dr.company_name, '') ILIKE $${params.length} OR s.name ILIKE $${params.length})`,
      );
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const [rowsRes, countsRes] = await Promise.all([
      db.query(
        `SELECT
           dr.id,
           dr.request_code AS "requestCode",
           dr.thread_id AS "threadId",
           dr.title,
           dr.description,
           dr.type,
           dr.priority,
           dr.status,
           dr.system_id AS "systemId",
           s.name AS "systemName",
           s.color AS "systemColor",
           dr.module_name AS "moduleName",
           dr.reported_version AS "reportedVersion",
           dr.company_id AS "companyId",
           COALESCE(c.trade_name, c.name, dr.company_name) AS "companyName",
           dr.is_internal AS "isInternal",
           dr.ticket_id AS "ticketId",
           t.code AS "ticketCode",
           dr.client_id AS "clientId",
           cl.name AS "clientName",
           dr.created_by_id AS "createdById",
           dr.created_by_name AS "createdByName",
           dr.assigned_to_id AS "assignedToId",
           dr.assigned_to_name AS "assignedToName",
           dr.development_id AS "developmentId",
           d.dev_code AS "developmentCode",
           d.status AS "developmentStatus",
           d.title AS "developmentTitle",
           rp.package_number AS "targetPackageNumber",
           rp.title AS "targetPackageTitle",
           dr.rejection_reason AS "rejectionReason",
           dr.created_at AS "createdAt",
           dr.updated_at AS "updatedAt",
           (SELECT COUNT(*)::int FROM dev_comments dc WHERE dc.thread_id = dr.thread_id AND dc.type = 'comment') AS "commentsCount",
           CASE
             WHEN dr.development_id IS NOT NULL THEN (
               SELECT COUNT(DISTINCT COALESCE(dr2.company_id::text, dr2.client_id::text, dr2.id::text))::int
               FROM dev_requests dr2 WHERE dr2.development_id = dr.development_id
             )
             ELSE 1
           END AS "linkedClientsCount"
         FROM dev_requests dr
         INNER JOIN systems s ON s.id = dr.system_id
         LEFT JOIN companies c ON c.id = dr.company_id
         LEFT JOIN tickets t ON t.id = dr.ticket_id
         LEFT JOIN clients cl ON cl.id = dr.client_id
         LEFT JOIN developments d ON d.id = dr.development_id
         LEFT JOIN release_packages rp ON rp.id = d.target_package_id
         ${whereSql}
         ORDER BY
           CASE dr.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END ASC,
           dr.created_at DESC`,
        params,
      ),
      db.query<{ status: DevRequestStatus; count: number }>(
        `SELECT status, COUNT(*)::int AS count FROM dev_requests GROUP BY status`,
      ),
    ]);

    const counts: Record<string, number> = {
      nova: 0,
      em_analise: 0,
      aguardando_cliente: 0,
      aprovada: 0,
      recusada: 0,
      concluida: 0,
    };
    for (const r of countsRes.rows) counts[r.status] = r.count;

    return { items: rowsRes.rows, counts };
  }

  async getById(id: string) {
    const db = getPool();
    const res = await db.query(
      `SELECT
         dr.id,
         dr.request_code AS "requestCode",
         dr.thread_id AS "threadId",
         dr.title,
         dr.description,
         dr.type,
         dr.priority,
         dr.status,
         dr.system_id AS "systemId",
         s.name AS "systemName",
         s.color AS "systemColor",
         dr.module_name AS "moduleName",
         dr.reported_version AS "reportedVersion",
         dr.company_id AS "companyId",
         COALESCE(c.trade_name, c.name, dr.company_name) AS "companyName",
         dr.is_internal AS "isInternal",
         dr.ticket_id AS "ticketId",
         t.code AS "ticketCode",
         dr.client_id AS "clientId",
         cl.name AS "clientName",
         dr.created_by_id AS "createdById",
         dr.created_by_name AS "createdByName",
         dr.assigned_to_id AS "assignedToId",
         dr.assigned_to_name AS "assignedToName",
         dr.development_id AS "developmentId",
         d.dev_code AS "developmentCode",
         d.status AS "developmentStatus",
         d.title AS "developmentTitle",
         rp.package_number AS "targetPackageNumber",
         rp.title AS "targetPackageTitle",
         dr.rejection_reason AS "rejectionReason",
         dr.created_at AS "createdAt",
         dr.updated_at AS "updatedAt"
       FROM dev_requests dr
       INNER JOIN systems s ON s.id = dr.system_id
       LEFT JOIN companies c ON c.id = dr.company_id
       LEFT JOIN tickets t ON t.id = dr.ticket_id
       LEFT JOIN clients cl ON cl.id = dr.client_id
       LEFT JOIN developments d ON d.id = dr.development_id
       LEFT JOIN release_packages rp ON rp.id = d.target_package_id
       WHERE dr.id = $1::uuid
       LIMIT 1`,
      [id],
    );
    if (!res.rows[0]) throw httpError(404, 'Solicitação não encontrada.', 'DEV_REQUEST_NOT_FOUND');
    return res.rows[0];
  }

  async create(
    input: {
      title: string;
      description?: string;
      type?: DevItemType;
      priority?: DevPriority;
      systemId: string;
      moduleName?: string;
      reportedVersion?: string;
      companyId?: string | null;
      isInternal?: boolean;
      ticketId?: string | null;
      assignedToId?: string | null;
      linkToDevelopmentId?: string | null;
    },
    actor: DevActor,
  ) {
    const title = (input.title || '').trim();
    if (!title) throw httpError(400, 'Título da solicitação é obrigatório.', 'TITLE_REQUIRED');
    if (!input.systemId || !isUuid(input.systemId)) {
      throw httpError(400, 'Selecione para qual sistema é esta solicitação.', 'SYSTEM_REQUIRED');
    }

    const system = await getRepository(SystemEntity).findById(input.systemId);
    if (!system) throw httpError(404, 'Sistema selecionado não encontrado.', 'SYSTEM_NOT_FOUND');

    let ticket: Ticket | null = null;
    let companyId = input.companyId && isUuid(input.companyId) ? input.companyId : null;
    let clientId: string | null = null;

    if (input.ticketId && isUuid(input.ticketId)) {
      ticket = await getRepository(Ticket).findById(input.ticketId);
      if (ticket) {
        clientId = ticket.clientId;
        if (!companyId && ticket.companyId) companyId = ticket.companyId;
      }
    }

    const company = companyId ? await getRepository(Company).findById(companyId) : null;
    const assignee =
      input.assignedToId && isUuid(input.assignedToId)
        ? await getRepository(User).findById(input.assignedToId)
        : null;

    let linkedDev: Development | null = null;
    if (input.linkToDevelopmentId && isUuid(input.linkToDevelopmentId)) {
      linkedDev = await getRepository(Development).findById(input.linkToDevelopmentId);
      if (!linkedDev) throw httpError(404, 'Demanda de desenvolvimento não encontrada.', 'DEV_NOT_FOUND');
    }

    const threadId = linkedDev ? linkedDev.threadId : await this.threads.createThread();
    const requestCode = await nextRequestCode();

    const created = await getRepository(DevRequest).insert({
      requestCode,
      threadId,
      title,
      description: (input.description || '').trim(),
      type: VALID_TYPES.includes(input.type as DevItemType) ? (input.type as DevItemType) : 'improvement',
      priority: VALID_PRIORITIES.includes(input.priority as DevPriority)
        ? (input.priority as DevPriority)
        : 'medium',
      status: linkedDev ? 'aprovada' : 'nova',
      systemId: system.id,
      moduleName: (input.moduleName || '').trim(),
      reportedVersion: (input.reportedVersion || '').trim(),
      companyId: company?.id ?? null,
      companyName: company ? company.tradeName || company.name : null,
      isInternal: Boolean(input.isInternal || (!company && !ticket)),
      ticketId: ticket?.id ?? null,
      clientId,
      createdById: actor.userId,
      createdByName: actor.username,
      assignedToId: assignee?.id ?? null,
      assignedToName: assignee?.username ?? '',
      developmentId: linkedDev?.id ?? null,
      rejectionReason: '',
    });

    await this.threads.addSystemEvent(
      threadId,
      linkedDev
        ? `Solicitação ${requestCode} aberta por ${actor.username}${ticket ? ` (Ticket #${ticket.code})` : ''} e vinculada diretamente à demanda ${linkedDev.devCode}.`
        : `Solicitação ${requestCode} criada por ${actor.username}${ticket ? ` a partir do atendimento #${ticket.code}` : ''}.`,
      actor,
      created.id,
    );

    let systemMessage: Message | null = null;
    if (ticket) {
      systemMessage = await getRepository(Message).insert({
        ticketId: ticket.id,
        channelId: ticket.channelId,
        clientId: ticket.clientId,
        senderUserId: actor.userId,
        body: `Solicitação de desenvolvimento "${created.title}" (${requestCode} · ${system.name}) aberta por ${actor.username}${linkedDev ? ` e vinculada a ${linkedDev.devCode}` : ''}.`,
        type: 'system',
        direction: 'system',
        visibility: 'internal',
        timestamp: new Date(),
        status: 'sent',
        delivered: true,
        read: true,
        metadata: {
          event: 'dev-request-created',
          requestId: created.id,
          requestCode,
          developmentId: linkedDev?.id ?? null,
        },
      });

      socketEmitter.emitToTickets('message:received', {
        ticketId: ticket.id,
        message: systemMessage,
      });
    }

    const detail = await this.getById(created.id);
    socketEmitter.emitToTickets('dev-request:updated', { request: detail });
    return { request: detail, systemMessage };
  }

  async update(
    id: string,
    input: Partial<{
      title: string;
      description: string;
      type: DevItemType;
      priority: DevPriority;
      status: DevRequestStatus;
      systemId: string;
      moduleName: string;
      reportedVersion: string;
      assignedToId: string | null;
      companyId: string | null;
      isInternal: boolean;
    }>,
    actor: DevActor,
  ) {
    const repo = getRepository(DevRequest);
    const existing = await repo.findById(id);
    if (!existing) throw httpError(404, 'Solicitação não encontrada.', 'DEV_REQUEST_NOT_FOUND');

    const patch: Record<string, unknown> = {};
    if (input.title !== undefined && input.title.trim()) patch.title = input.title.trim();
    if (input.description !== undefined) patch.description = input.description.trim();
    if (input.type !== undefined && VALID_TYPES.includes(input.type)) patch.type = input.type;
    if (input.priority !== undefined && VALID_PRIORITIES.includes(input.priority)) {
      patch.priority = input.priority;
    }
    if (input.status !== undefined && VALID_REQ_STATUSES.includes(input.status)) {
      patch.status = input.status;
    }
    if (input.systemId !== undefined && isUuid(input.systemId)) patch.systemId = input.systemId;
    if (input.moduleName !== undefined) patch.moduleName = input.moduleName.trim();
    if (input.reportedVersion !== undefined) patch.reportedVersion = input.reportedVersion.trim();
    if (input.isInternal !== undefined) patch.isInternal = Boolean(input.isInternal);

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

    if (input.companyId !== undefined) {
      if (input.companyId && isUuid(input.companyId)) {
        const c = await getRepository(Company).findById(input.companyId);
        patch.companyId = c?.id ?? null;
        patch.companyName = c ? c.tradeName || c.name : null;
      } else {
        patch.companyId = null;
        patch.companyName = null;
      }
    }

    await repo.update({ id }, patch);

    if (input.status && input.status !== existing.status) {
      await this.threads.addSystemEvent(
        existing.threadId,
        `${actor.username} alterou o status da solicitação ${existing.requestCode} para "${input.status}".`,
        actor,
        existing.id,
      );
    }

    const detail = await this.getById(id);
    socketEmitter.emitToTickets('dev-request:updated', { request: detail });
    return detail;
  }

  /**
   * Aprova uma solicitação:
   * - mode = 'create': cria uma nova Demanda no Kanban herdando a mesma thread_id (comentários persistem!)
   * - mode = 'link': vincula N:1 a uma Demanda já existente unificando os comentários na thread da Demanda!
   */
  async approve(
    id: string,
    input: {
      mode: 'create' | 'link';
      developmentId?: string;
      targetStatus?: DevelopmentStatus;
      assignedToId?: string | null;
      targetPackageId?: string | null;
      priority?: DevPriority;
      title?: string;
    },
    actor: DevActor,
  ) {
    const reqRepo = getRepository(DevRequest);
    const request = await reqRepo.findById(id);
    if (!request) throw httpError(404, 'Solicitação não encontrada.', 'DEV_REQUEST_NOT_FOUND');

    const devRepo = getRepository(Development);
    let dev: Development;

    if (input.mode === 'link') {
      if (!input.developmentId || !isUuid(input.developmentId)) {
        throw httpError(400, 'Selecione a demanda existente para vincular.', 'DEVELOPMENT_REQUIRED');
      }
      const existingDev = await devRepo.findById(input.developmentId);
      if (!existingDev) throw httpError(404, 'Demanda de destino não encontrada.', 'DEV_NOT_FOUND');

      await this.threads.mergeThreadInto(request.threadId, existingDev.threadId, request.id);
      await reqRepo.update(
        { id: request.id },
        {
          status:
            existingDev.status === 'em_producao' ||
            existingDev.status === 'conferido' ||
            existingDev.status === 'entregas_versoes'
              ? 'concluida'
              : 'aprovada',
          developmentId: existingDev.id,
          threadId: existingDev.threadId,
          rejectionReason: '',
        },
      );

      await this.threads.addSystemEvent(
        existingDev.threadId,
        `${actor.username} aprovou ${request.requestCode} e vinculou à demanda ${existingDev.devCode}.`,
        actor,
        request.id,
      );
      dev = existingDev;
    } else {
      const assigneeId =
        input.assignedToId !== undefined ? input.assignedToId : request.assignedToId;
      const assignee =
        assigneeId && isUuid(assigneeId) ? await getRepository(User).findById(assigneeId) : null;

      const status: DevelopmentStatus = input.targetStatus || 'backlog';
      const maxPosRes = await getPool().query<{ maxPos: number }>(
        `SELECT COALESCE(MAX(position), -1)::int AS "maxPos" FROM developments WHERE status = $1`,
        [status],
      );

      const devCode = await nextDevCode();
      dev = await devRepo.insert({
        devCode,
        threadId: request.threadId, // MESMA THREAD -> comentários persistem 100%!
        parentId: null,
        isBlockingParent: true,
        title: (input.title || request.title).trim(),
        description: request.description,
        type: request.type,
        priority: input.priority || request.priority,
        status,
        position: (maxPosRes.rows[0]?.maxPos ?? -1) + 1,
        systemId: request.systemId,
        moduleName: request.moduleName,
        targetPackageId:
          input.targetPackageId && isUuid(input.targetPackageId) ? input.targetPackageId : null,
        targetSystemVersionId: null,
        assignedToId: assignee?.id ?? null,
        assignedToName: assignee?.username ?? '',
        createdById: actor.userId,
        createdByName: actor.username,
        branchName: '',
        prUrl: '',
        dueDate: null,
        startedAt: null,
        completedAt: null,
        labels: [],
      });

      await reqRepo.update(
        { id: request.id },
        {
          status: 'aprovada',
          developmentId: dev.id,
          rejectionReason: '',
        },
      );

      await this.threads.addSystemEvent(
        request.threadId,
        `${actor.username} aprovou ${request.requestCode} e criou a demanda ${dev.devCode} no Kanban.`,
        actor,
        request.id,
      );
    }

    const detail = await this.getById(request.id);
    socketEmitter.emitToTickets('dev-request:updated', { request: detail });
    socketEmitter.emitToTickets('dev:updated', { developmentId: dev.id });
    return { request: detail, developmentId: dev.id, devCode: dev.devCode };
  }

  async reject(id: string, reason: string, actor: DevActor) {
    const cleanReason = (reason || '').trim();
    if (!cleanReason) {
      throw httpError(400, 'Informe o motivo da recusa.', 'REJECTION_REASON_REQUIRED');
    }
    const repo = getRepository(DevRequest);
    const request = await repo.findById(id);
    if (!request) throw httpError(404, 'Solicitação não encontrada.', 'DEV_REQUEST_NOT_FOUND');

    await repo.update({ id }, { status: 'recusada', rejectionReason: cleanReason });
    await this.threads.addSystemEvent(
      request.threadId,
      `${actor.username} recusou ${request.requestCode}. Motivo: ${cleanReason}`,
      actor,
      request.id,
    );

    const detail = await this.getById(id);
    socketEmitter.emitToTickets('dev-request:updated', { request: detail });
    return detail;
  }

  async requestInfo(id: string, note: string | undefined, actor: DevActor) {
    const repo = getRepository(DevRequest);
    const request = await repo.findById(id);
    if (!request) throw httpError(404, 'Solicitação não encontrada.', 'DEV_REQUEST_NOT_FOUND');

    await repo.update({ id }, { status: 'aguardando_cliente' });
    await this.threads.addSystemEvent(
      request.threadId,
      note?.trim()
        ? `${actor.username} marcou como Aguardando cliente: ${note.trim()}`
        : `${actor.username} marcou ${request.requestCode} como Aguardando cliente.`,
      actor,
      request.id,
    );

    const detail = await this.getById(id);
    socketEmitter.emitToTickets('dev-request:updated', { request: detail });
    return detail;
  }
}
