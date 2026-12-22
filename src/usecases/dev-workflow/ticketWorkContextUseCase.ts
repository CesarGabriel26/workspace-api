import { getPool, getRepository } from '@raymondfox/lite-orm';
import { Ticket } from '../../entities';
import { httpError } from '../../utils/http-error.util';

export default class TicketWorkContextUseCase {
  async execute(ticketId: string) {
    const ticket = await getRepository(Ticket).findById(ticketId);
    if (!ticket) throw httpError(404, 'Atendimento não encontrado.', 'TICKET_NOT_FOUND');

    const db = getPool();
    const matchClauses: string[] = [];
    const params: unknown[] = [];

    if (ticket.companyId) {
      params.push(ticket.companyId);
      matchClauses.push(`company_id = $${params.length}::uuid`);
    }
    if (ticket.clientId) {
      params.push(ticket.clientId);
      matchClauses.push(`client_id = $${params.length}::uuid`);
    }
    params.push(ticket.id);
    matchClauses.push(`ticket_id = $${params.length}::uuid`);

    const matchSql = `(${matchClauses.join(' OR ')})`;

    const [tasksRes, devsRes] = await Promise.all([
      db.query(
        `SELECT
           id,
           task_code AS "taskCode",
           title,
           status,
           assigned_to_name AS "assignedToName",
           scheduled_date AS "scheduledDate",
           scheduled_time AS "scheduledTime",
           company_name AS "companyName",
           created_at AS "createdAt"
         FROM tasks
         WHERE ${matchSql}
           AND status NOT IN ('Concluído', 'Cancelado')
         ORDER BY created_at DESC
         LIMIT 25`,
        params,
      ),
      db.query(
        `SELECT
           dr.id AS "requestId",
           dr.request_code AS "requestCode",
           dr.title,
           dr.type,
           dr.priority,
           dr.status AS "requestStatus",
           s.name AS "systemName",
           dr.module_name AS "moduleName",
           dr.development_id AS "developmentId",
           d.dev_code AS "devCode",
           d.status AS "devStatus",
           rp.package_number AS "targetPackageNumber",
           rp.title AS "targetPackageTitle",
           rp.availability AS "targetPackageAvailability",
           CASE
             WHEN dr.development_id IS NOT NULL THEN (
               SELECT COUNT(DISTINCT COALESCE(dr2.company_id::text, dr2.client_id::text, dr2.id::text))::int
               FROM dev_requests dr2 WHERE dr2.development_id = dr.development_id
             )
             ELSE 1
           END AS "clientsCount",
           GREATEST(dr.updated_at, COALESCE(d.updated_at, dr.updated_at)) AS "updatedAt"
         FROM dev_requests dr
         INNER JOIN systems s ON s.id = dr.system_id
         LEFT JOIN developments d ON d.id = dr.development_id
         LEFT JOIN release_packages rp ON rp.id = d.target_package_id
         WHERE (${matchClauses.map((c) => `dr.${c}`).join(' OR ')})
           AND dr.status <> 'recusada'
         ORDER BY
           CASE WHEN dr.status = 'concluida' THEN 1 ELSE 0 END ASC,
           GREATEST(dr.updated_at, COALESCE(d.updated_at, dr.updated_at)) DESC
         LIMIT 25`,
        params,
      ),
    ]);

    return {
      openTasks: tasksRes.rows,
      devItems: devsRes.rows,
    };
  }
}
