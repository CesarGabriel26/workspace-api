import { getPool, getRepository } from '@raymondfox/lite-orm';
import { Channel, Ticket } from '../../../entities';
import { ListTicketsUseCaseDTO } from './listTicketsUseCaseDTO';

export default class ListTicketsUseCase {
  async execute(dto: ListTicketsUseCaseDTO) {
    const filters: Record<string, unknown> = {};

    if (dto.updatedSince) {
      filters.updatedAt = { $gte: new Date(dto.updatedSince) };
    } else if (dto.status) {
      const statuses = dto.status
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean);
      if (statuses.length) filters.status = { $in: statuses };
    }

    if (dto.channelId) {
      filters.channelId = dto.channelId;
    } else if (dto.channelType) {
      const channels = await getRepository(Channel).find({ filters: { type: dto.channelType } });
      const ids = channels.map((c) => c.id);
      if (!ids.length) {
        return {
          items: [],
          pagination: { pageIndex: dto.page, pageSize: dto.pageSize, totalItems: 0, totalPages: 0 },
        };
      }
      filters.channelId = { $in: ids };
    }

    if (dto.clientId) filters.clientId = dto.clientId;
    if (dto.companyId) filters.companyId = dto.companyId;
    if (dto.departmentId) filters.departmentId = dto.departmentId;
    if (dto.assignedToId) filters.acceptedById = dto.assignedToId;

    if (dto.scope === 'mine') {
      filters.$or = [
        { acceptedById: dto.visibleToUserId },
        { status: 'Aguardando', department: 'Aguardando' },
        ...(dto.visibleDepartmentId
          ? [{ status: 'Aguardando', departmentId: dto.visibleDepartmentId }]
          : [{ status: 'Aguardando', department: dto.visibleDepartment }]),
      ];
    } else if (dto.scope === 'team') {
      filters.$or = [
        { acceptedById: dto.visibleToUserId },
        { status: 'Aguardando', department: 'Aguardando' },
        ...(dto.visibleDepartmentId
          ? [{ departmentId: dto.visibleDepartmentId }]
          : [{ department: dto.visibleDepartment }]),
      ];
    }

    const result = await getRepository(Ticket).paginate({
      page: dto.page,
      pageSize: dto.pageSize,
      filters,
      sort: { updatedAt: 'desc' },
      fields: {
        $include: [
          'id',
          'code',
          'clientId',
          'channelId',
          'companyId',
          'phoneNumber',
          'contactIdentifier',
          'originMetadata',
          'departmentId',
          'department',
          'status',
          'unreadCount',
          'acceptedById',
          'acceptedByName',
          'closedById',
          'closedByName',
          'openedAt',
          'closedAt',
          'closeReason',
          'closeActivity',
          'resolutionStatus',
          'isHibernated',
          'createdAt',
          'updatedAt',
          'client.name',
          'client.pushname',
          'client.phone',
          'client.email',
          'client.profilePicUrl',
          'company.id',
          'company.name',
          'company.tradeName',
          'company.code',
          'company.cnpj',
          'channel.key',
          'channel.name',
          'channel.type',
        ],
      },
    });

    const ticketIds = result.items.map((item) => item.id);
    if (!ticketIds.length) {
      return result;
    }

    const db = getPool();

    // Carrega etiquetas, última mensagem e contadores de tarefas/desenvolvimentos em lote (zero N+1)
    const companyIds = Array.from(
      new Set(result.items.map((t) => t.companyId).filter((v): v is string => Boolean(v))),
    );
    const clientIds = Array.from(
      new Set(result.items.map((t) => t.clientId).filter((v): v is string => Boolean(v))),
    );

    const [labelsRows, lastMsgRows, openTaskRows, devReqRows] = await Promise.all([
      db.query<{ ticket_id: string; id: string; name: string; color: string }>(
        `SELECT tl.ticket_id, l.id, l.name, l.color
         FROM ticket_labels tl
         INNER JOIN labels l ON l.id = tl.label_id
         WHERE tl.ticket_id = ANY($1::uuid[])`,
        [ticketIds],
      ),
      dto.includePreview
        ? db.query<{
            ticket_id: string;
            id: string;
            body: string;
            type: string;
            direction: string;
            visibility: string;
            deleted: boolean;
            timestamp: Date;
            file_name: string | null;
          }>(
            `SELECT DISTINCT ON (ticket_id)
                ticket_id, id, body, type, direction, visibility, deleted, timestamp, file_name
             FROM messages
             WHERE ticket_id = ANY($1::uuid[])
             ORDER BY ticket_id, timestamp DESC`,
            [ticketIds],
          )
        : Promise.resolve({ rows: [] }),
      db.query<{ id: string; company_id: string | null; client_id: string | null; ticket_id: string | null }>(
        `SELECT id, company_id, client_id, ticket_id
         FROM tasks
         WHERE status NOT IN ('Concluído', 'Cancelado')
           AND (
             ticket_id = ANY($1::uuid[])
             OR ($2::uuid[] <> '{}'::uuid[] AND company_id = ANY($2::uuid[]))
             OR ($3::uuid[] <> '{}'::uuid[] AND client_id = ANY($3::uuid[]))
           )`,
        [ticketIds, companyIds, clientIds],
      ),
      db.query<{
        id: string;
        company_id: string | null;
        client_id: string | null;
        ticket_id: string | null;
        status: string;
        updated_at: Date;
      }>(
        `SELECT id, company_id, client_id, ticket_id, status, updated_at
         FROM dev_requests
         WHERE status <> 'recusada'
           AND (
             ticket_id = ANY($1::uuid[])
             OR ($2::uuid[] <> '{}'::uuid[] AND company_id = ANY($2::uuid[]))
             OR ($3::uuid[] <> '{}'::uuid[] AND client_id = ANY($3::uuid[]))
           )`,
        [ticketIds, companyIds, clientIds],
      ),
    ]);

    const labelsByTicket = new Map<string, Array<{ id: string; name: string; color: string }>>();
    for (const row of labelsRows.rows) {
      const list = labelsByTicket.get(row.ticket_id) || [];
      list.push({ id: row.id, name: row.name, color: row.color });
      labelsByTicket.set(row.ticket_id, list);
    }

    const lastMessageByTicket = new Map<string, Record<string, unknown>>();
    for (const row of lastMsgRows.rows) {
      lastMessageByTicket.set(row.ticket_id, {
        id: row.id,
        body: row.body,
        type: row.type,
        direction: row.direction,
        visibility: row.visibility,
        deleted: row.deleted,
        timestamp: row.timestamp,
        fileName: row.file_name,
      });
    }

    const sevenDaysAgo = Date.now() - 7 * 86_400_000;

    let items = result.items.map((ticket) => {
      const taskSet = new Set<string>();
      for (const tk of openTaskRows.rows) {
        if (
          tk.ticket_id === ticket.id ||
          (ticket.companyId && tk.company_id === ticket.companyId) ||
          (ticket.clientId && tk.client_id === ticket.clientId)
        ) {
          taskSet.add(tk.id);
        }
      }

      const openDevSet = new Set<string>();
      const publishedDevSet = new Set<string>();
      for (const dr of devReqRows.rows) {
        if (
          dr.ticket_id === ticket.id ||
          (ticket.companyId && dr.company_id === ticket.companyId) ||
          (ticket.clientId && dr.client_id === ticket.clientId)
        ) {
          if (dr.status === 'concluida') {
            if (new Date(dr.updated_at).getTime() >= sevenDaysAgo) {
              publishedDevSet.add(dr.id);
            }
          } else {
            openDevSet.add(dr.id);
          }
        }
      }

      return {
        ...ticket,
        labels: labelsByTicket.get(ticket.id) || [],
        openTasksCount: taskSet.size,
        openDevCount: openDevSet.size,
        publishedDevCount: publishedDevSet.size,
        ...(dto.includePreview ? { lastMessage: lastMessageByTicket.get(ticket.id) || null } : {}),
      };
    });

    if (dto.search && dto.search.trim()) {
      const term = dto.search.trim().toLowerCase();
      items = items.filter((item: any) => {
        const haystack = [
          String(item.code || ''),
          item.contactIdentifier || '',
          item.phoneNumber || '',
          item.client?.name || '',
          item.client?.pushname || '',
          item.client?.email || '',
          item.company?.name || '',
          item.company?.tradeName || '',
          item.company?.code || '',
          item.company?.cnpj || '',
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(term);
      });
    }

    items.sort((a: any, b: any) => {
      const tsA = new Date(a.lastMessage?.timestamp || a.updatedAt || a.createdAt || 0).getTime();
      const tsB = new Date(b.lastMessage?.timestamp || b.updatedAt || b.createdAt || 0).getTime();
      return (Number.isNaN(tsB) ? 0 : tsB) - (Number.isNaN(tsA) ? 0 : tsA);
    });

    return {
      ...result,
      items,
    };
  }
}
