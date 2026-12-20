import { getPool } from '@raymondfox/lite-orm';
import { SearchMessagesDTO } from './searchMessagesUseCaseDTO';

export default class SearchMessagesUseCase {
  async execute(dto: SearchMessagesDTO) {
    const db = getPool();
    const conditions: string[] = [
      `(m.search_vector @@ plainto_tsquery('portuguese', $1) OR m.body ILIKE $2 OR m.file_name ILIKE $2)`,
    ];
    const params: unknown[] = [dto.q, `%${dto.q}%`];

    if (dto.ticketId) {
      params.push(dto.ticketId);
      conditions.push(`m.ticket_id = $${params.length}`);
    }
    if (dto.clientId) {
      params.push(dto.clientId);
      conditions.push(`m.client_id = $${params.length}`);
    }
    if (dto.channelId) {
      params.push(dto.channelId);
      conditions.push(`m.channel_id = $${params.length}`);
    }
    if (dto.companyId) {
      params.push(dto.companyId);
      conditions.push(`t.company_id = $${params.length}`);
    }

    const whereSql = conditions.join(' AND ');
    const offset = (dto.page - 1) * dto.pageSize;

    const countResult = await db.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total
       FROM messages m
       LEFT JOIN tickets t ON t.id = m.ticket_id
       WHERE ${whereSql}`,
      params,
    );

    const totalItems = Number(countResult.rows[0]?.total || 0);
    const dataParams = [...params, dto.pageSize, offset];

    const dataResult = await db.query(
      `SELECT
          m.id, m.ticket_id AS "ticketId", m.channel_id AS "channelId",
          m.client_id AS "clientId", m.body, m.type, m.direction, m.visibility,
          m.timestamp, m.file_name AS "fileName", m.deleted,
          t.code AS "ticketCode", t.status AS "ticketStatus", t.department AS "ticketDepartment",
          c.name AS "clientName", c.phone AS "clientPhone", c.email AS "clientEmail"
       FROM messages m
       LEFT JOIN tickets t ON t.id = m.ticket_id
       LEFT JOIN clients c ON c.id = m.client_id
       WHERE ${whereSql}
       ORDER BY m.timestamp DESC
       LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
      dataParams,
    );

    return {
      items: dataResult.rows,
      pagination: {
        pageIndex: dto.page,
        pageSize: dto.pageSize,
        totalItems,
        totalPages: Math.ceil(totalItems / dto.pageSize),
      },
    };
  }
}
