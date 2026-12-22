import Joi from 'joi';
import { getPool } from '@raymondfox/lite-orm';
import { AuthenticatedRequest } from '../../middleware/auth.middleware';
import { Segments } from '../../middleware/request-validator.middleware';

export const reportDateSchema = {
  [Segments.QUERY]: Joi.object({
    startDate: Joi.string().isoDate().required(),
    endDate: Joi.string().isoDate().required(),
    departmentId: Joi.string().uuid().allow(''),
    userId: Joi.string().uuid().allow(''),
  }).required(),
};

export interface ReportPeriodDTO {
  startDate: string;
  endDate: string;
  departmentId?: string;
  userId?: string;
}

const buildTicketFilter = (dto: ReportPeriodDTO) => {
  const values: unknown[] = [new Date(dto.startDate), new Date(dto.endDate)];
  let where = 't.opened_at >= $1 AND t.opened_at <= $2';
  if (dto.departmentId) {
    values.push(dto.departmentId);
    where += ` AND t.department_id = $${values.length}`;
  }
  return { where, values };
};

export default class ReportingUseCase {
  async tickets(dto: ReportPeriodDTO) {
    const db = getPool();
    const { where, values } = buildTicketFilter(dto);
    const [summaryResult, departmentResult, dailyResult, hourlyResult, closureResult, userResult, companyResult, clientsResult, responseResult] = await Promise.all([
      db.query(`SELECT COUNT(*)::int AS "totalTickets",
        COUNT(*) FILTER (WHERE status <> 'Encerrado')::int AS "openTickets",
        COUNT(*) FILTER (WHERE status = 'Atendendo')::int AS "attendingTickets",
        COUNT(*) FILTER (WHERE status = 'Aguardando')::int AS "waitingTickets",
        COALESCE(AVG(EXTRACT(EPOCH FROM (closed_at - opened_at)) / 3600) FILTER (WHERE status = 'Encerrado' AND closed_at IS NOT NULL), 0)::float AS "avgResolutionTimeHours"
        FROM tickets t WHERE ${where}`, values),
      db.query(`SELECT department AS "_id", COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE status <> 'Encerrado')::int AS open
        FROM tickets t WHERE ${where} GROUP BY department ORDER BY total DESC`, values),
      db.query(`SELECT DATE_TRUNC('day', opened_at AT TIME ZONE 'America/Sao_Paulo') AS day, COUNT(*)::int AS total
        FROM tickets t WHERE ${where} GROUP BY day ORDER BY day`, values),
      db.query(`SELECT EXTRACT(HOUR FROM opened_at AT TIME ZONE 'America/Sao_Paulo')::int AS hour, COUNT(*)::int AS count
        FROM tickets t WHERE ${where} GROUP BY hour ORDER BY hour`, values),
      db.query(`SELECT close_reason AS reason, close_activity AS activity, COUNT(*)::int AS count
        FROM tickets t WHERE ${where} AND status = 'Encerrado' AND close_reason IS NOT NULL
        GROUP BY close_reason, close_activity ORDER BY count DESC LIMIT 10`, values),
      db.query(`SELECT accepted_by_name AS "_id", COUNT(*)::int AS total FROM tickets t
        WHERE ${where} AND accepted_by_name IS NOT NULL GROUP BY accepted_by_name ORDER BY total DESC LIMIT 20`, values),
      db.query(`SELECT c.name AS "_id", COUNT(*)::int AS total FROM tickets t JOIN companies c ON c.id = t.company_id
        WHERE ${where} GROUP BY c.name ORDER BY total DESC LIMIT 10`, values),
      db.query(`SELECT COALESCE(NULLIF(c.name, ''), NULLIF(c.pushname, ''), NULLIF(c.phone, ''), 'Cliente') AS "_id",
        c.phone AS "phoneNumber", COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE t.status <> 'Encerrado')::int AS open,
        COALESCE(AVG(EXTRACT(EPOCH FROM (t.closed_at - t.opened_at)) / 3600) FILTER (WHERE t.status = 'Encerrado' AND t.closed_at IS NOT NULL), 0)::float AS "avgResolutionTimeHours"
        FROM tickets t JOIN clients c ON c.id = t.client_id WHERE ${where}
        GROUP BY c.id ORDER BY total DESC LIMIT 10`, values),
      db.query(`WITH first_in AS (
          SELECT DISTINCT ON (m.ticket_id) m.ticket_id, m.timestamp AS received_at
          FROM messages m JOIN tickets t ON t.id = m.ticket_id
          WHERE ${where} AND m.direction = 'inbound' AND m.visibility = 'public' AND m.deleted = FALSE
          ORDER BY m.ticket_id, m.timestamp ASC
        ), first_out AS (
          SELECT DISTINCT ON (m.ticket_id) m.ticket_id, m.timestamp AS sent_at
          FROM messages m JOIN tickets t ON t.id = m.ticket_id
          WHERE ${where} AND m.direction = 'outbound' AND m.visibility = 'public' AND m.deleted = FALSE
            AND m.type <> 'system' AND m.bot_message_key IS NULL
          ORDER BY m.ticket_id, m.timestamp ASC
        )
        SELECT COUNT(*) FILTER (WHERE o.sent_at > i.received_at)::int AS "totalWithMessages",
          COUNT(*) FILTER (WHERE o.sent_at > i.received_at AND o.sent_at <= i.received_at + INTERVAL '1 hour')::int AS "fastResponse"
        FROM first_in i LEFT JOIN first_out o ON o.ticket_id = i.ticket_id`, values),
    ]);

    const summary = summaryResult.rows[0] || { totalTickets: 0, openTickets: 0, attendingTickets: 0, waitingTickets: 0, avgResolutionTimeHours: 0 };
    const response = responseResult.rows[0] || { totalWithMessages: 0, fastResponse: 0 };
    const responseRate = Number(response.totalWithMessages) ? Number(response.fastResponse) / Number(response.totalWithMessages) * 100 : 0;
    const dailyStats = dailyResult.rows.map((row: any) => {
      const date = new Date(row.day);
      return { _id: { day: date.getUTCDate(), month: date.getUTCMonth() + 1, year: date.getUTCFullYear() }, total: row.total };
    });
    const hours = new Map(hourlyResult.rows.map((row: any) => [Number(row.hour), Number(row.count)]));
    const closureReasons = closureResult.rows.map((row: any) => ({ _id: { reason: row.reason, activity: row.activity }, count: row.count }));

    return {
      period: { startDate: dto.startDate, endDate: dto.endDate, department: dto.departmentId || 'Todos' },
      summary: { ...summary, firstResponseRate: responseRate },
      departmentStats: departmentResult.rows,
      dailyStats,
      hourlyStats: Array.from({ length: 24 }, (_, hour) => ({ _id: hour, count: hours.get(hour) || 0 })),
      closureReasons,
      closureReasonsChart: closureReasons.reduce((acc: Array<{ _id: string; count: number }>, row: any) => {
        const existing = acc.find((item) => item._id === row._id.reason);
        if (existing) existing.count += row.count;
        else acc.push({ _id: row._id.reason, count: row.count });
        return acc;
      }, []).sort((a, b) => b.count - a.count).slice(0, 6),
      userStats: userResult.rows,
      companyStats: companyResult.rows,
      topClients: clientsResult.rows,
    };
  }

  async trends(dto: ReportPeriodDTO) {
    const db = getPool();
    const { where, values } = buildTicketFilter(dto);
    const result = await db.query(`SELECT DATE_TRUNC('day', opened_at AT TIME ZONE 'America/Sao_Paulo') AS day,
      COUNT(*)::int AS total, COUNT(*) FILTER (WHERE status = 'Encerrado')::int AS closed,
      COUNT(*) FILTER (WHERE status = 'Aguardando')::int AS waiting,
      COUNT(*) FILTER (WHERE status = 'Atendendo')::int AS attending
      FROM tickets t WHERE ${where} GROUP BY day ORDER BY day`, values);
    return { period: { startDate: dto.startDate, endDate: dto.endDate }, items: result.rows };
  }

  async userPerformance(dto: ReportPeriodDTO) {
    if (!dto.userId) throw Object.assign(new Error('Selecione um usuário.'), { status: 400, code: 'USER_REQUIRED' });
    const db = getPool();
    const values: unknown[] = [new Date(dto.startDate), new Date(dto.endDate), dto.userId];
    let where = 't.opened_at >= $1 AND t.opened_at <= $2 AND t.accepted_by_id = $3';
    if (dto.departmentId) { values.push(dto.departmentId); where += ` AND t.department_id = $${values.length}`; }
    const result = await db.query(`WITH owned AS (
        SELECT t.* FROM tickets t WHERE ${where}
      ), first_in AS (
        SELECT DISTINCT ON (m.ticket_id) m.ticket_id, m.timestamp AS received_at
        FROM messages m JOIN owned t ON t.id = m.ticket_id
        WHERE m.direction = 'inbound' AND m.visibility = 'public' AND m.deleted = FALSE
        ORDER BY m.ticket_id, m.timestamp
      ), first_out AS (
        SELECT DISTINCT ON (m.ticket_id) m.ticket_id, m.timestamp AS sent_at
        FROM messages m JOIN owned t ON t.id = m.ticket_id
        WHERE m.direction = 'outbound' AND m.visibility = 'public' AND m.deleted = FALSE
          AND m.type <> 'system' AND m.bot_message_key IS NULL
        ORDER BY m.ticket_id, m.timestamp
      ), interaction_counts AS (
        SELECT m.ticket_id, COUNT(*)::int AS total FROM messages m JOIN owned t ON t.id = m.ticket_id
        WHERE m.deleted = FALSE AND m.visibility = 'public' AND m.type <> 'system'
        GROUP BY m.ticket_id
      )
      SELECT u.username, COUNT(t.id)::int AS "totalTickets",
        COALESCE(AVG(EXTRACT(EPOCH FROM (t.closed_at-t.opened_at))/3600) FILTER (WHERE t.closed_at IS NOT NULL),0)::float AS "avgResolutionTimeHours",
        COALESCE(AVG(EXTRACT(EPOCH FROM (o.sent_at-i.received_at))/60) FILTER (WHERE o.sent_at > i.received_at),0)::float AS "avgFirstResponseTimeMinutes",
        COALESCE(AVG(EXTRACT(EPOCH FROM (t.closed_at-o.sent_at))/60) FILTER (WHERE t.closed_at IS NOT NULL AND o.sent_at IS NOT NULL),0)::float AS "avgServiceTimeMinutes",
        0::int AS "reopenedTickets",
        COUNT(i.ticket_id)::int AS "ticketsWithMessages",
        COUNT(ic.ticket_id)::int AS "ticketsWithInteractions",
        COALESCE(SUM(ic.total),0)::int AS "totalInteractions"
      FROM owned t JOIN users u ON u.id = t.accepted_by_id
      LEFT JOIN first_in i ON i.ticket_id = t.id LEFT JOIN first_out o ON o.ticket_id = t.id
      LEFT JOIN interaction_counts ic ON ic.ticket_id = t.id
      GROUP BY u.username`, values);
    const row = result.rows[0] || { username: '', totalTickets: 0, avgResolutionTimeHours: 0, avgFirstResponseTimeMinutes: 0, avgServiceTimeMinutes: 0, reopenedTickets: 0, ticketsWithMessages: 0, ticketsWithInteractions: 0, totalInteractions: 0 };
    return { username: row.username, period: { startDate: dto.startDate, endDate: dto.endDate }, metrics: row };
  }
  async productQuality(dto: ReportPeriodDTO) {
    const db = getPool();
    const range = [new Date(dto.startDate), new Date(dto.endDate)];

    const [summaryRes, bySystemRes, topCompaniesRes] = await Promise.all([
      db.query(
        `SELECT
           (SELECT COUNT(*)::int FROM dev_requests WHERE created_at >= $1 AND created_at <= $2) AS "totalRequests",
           (SELECT COUNT(*)::int FROM dev_requests WHERE created_at >= $1 AND created_at <= $2 AND type = 'bug') AS "bugRequests",
           (SELECT COUNT(*)::int FROM dev_requests WHERE created_at >= $1 AND created_at <= $2 AND type = 'improvement') AS "improvementRequests",
           (SELECT COUNT(*)::int FROM developments WHERE created_at >= $1 AND created_at <= $2) AS "totalDevelopments",
           (SELECT COUNT(*)::int FROM developments WHERE status IN ('em_producao', 'conferido', 'entregas_versoes') AND completed_at >= $1 AND completed_at <= $2) AS "publishedDevelopments",
           (SELECT COUNT(*)::int FROM developments WHERE status NOT IN ('em_producao', 'conferido', 'entregas_versoes') AND type = 'bug') AS "openBugs",
           (SELECT COALESCE(AVG(EXTRACT(EPOCH FROM (completed_at - created_at)) / 3600.0), 0)::float
            FROM developments
            WHERE completed_at IS NOT NULL AND completed_at >= $1 AND completed_at <= $2) AS "avgLeadTimeHours"`,
        range,
      ),
      db.query(
        `SELECT
           s.id,
           s.name,
           s.color,
           COUNT(d.id)::int AS total,
           COUNT(*) FILTER (WHERE d.type = 'bug')::int AS bugs,
           COUNT(*) FILTER (WHERE d.type = 'improvement')::int AS improvements,
           COUNT(*) FILTER (WHERE d.status IN ('em_producao', 'conferido', 'entregas_versoes'))::int AS published
         FROM systems s
         INNER JOIN developments d ON d.system_id = s.id
         WHERE d.created_at >= $1 AND d.created_at <= $2
         GROUP BY s.id, s.name, s.color
         ORDER BY bugs DESC, total DESC
         LIMIT 12`,
        range,
      ),
      db.query(
        `SELECT
           COALESCE(c.trade_name, c.name, dr.company_name, 'Interna') AS "companyName",
           COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE dr.type = 'bug')::int AS bugs,
           COUNT(*) FILTER (WHERE dr.status NOT IN ('concluida', 'recusada'))::int AS open
         FROM dev_requests dr
         LEFT JOIN companies c ON c.id = dr.company_id
         WHERE dr.created_at >= $1 AND dr.created_at <= $2
         GROUP BY COALESCE(c.trade_name, c.name, dr.company_name, 'Interna')
         ORDER BY total DESC
         LIMIT 10`,
        range,
      ),
    ]);

    return {
      summary: summaryRes.rows[0] || {
        totalRequests: 0,
        bugRequests: 0,
        improvementRequests: 0,
        totalDevelopments: 0,
        publishedDevelopments: 0,
        openBugs: 0,
        avgLeadTimeHours: 0,
      },
      bySystem: bySystemRes.rows,
      topCompanies: topCompaniesRes.rows,
    };
  }
}

export class ReportingController {
  async tickets(req: AuthenticatedRequest, res: any, next: (error?: unknown) => void) {
    try { res.status(200).json(await new ReportingUseCase().tickets(req.query as unknown as ReportPeriodDTO)); }
    catch (error) { next(error); }
  }
  async trends(req: AuthenticatedRequest, res: any, next: (error?: unknown) => void) {
    try { res.status(200).json(await new ReportingUseCase().trends(req.query as unknown as ReportPeriodDTO)); }
    catch (error) { next(error); }
  }
  async userPerformance(req: AuthenticatedRequest, res: any, next: (error?: unknown) => void) {
    try { res.status(200).json(await new ReportingUseCase().userPerformance(req.query as unknown as ReportPeriodDTO)); }
    catch (error) { next(error); }
  }
  async productQuality(req: AuthenticatedRequest, res: any, next: (error?: unknown) => void) {
    try { res.status(200).json(await new ReportingUseCase().productQuality(req.query as unknown as ReportPeriodDTO)); }
    catch (error) { next(error); }
  }
}
