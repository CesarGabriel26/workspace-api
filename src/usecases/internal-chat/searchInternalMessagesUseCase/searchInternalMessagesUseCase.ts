import { getPool } from '@raymondfox/lite-orm';
import { SearchInternalMessagesDTO } from './searchInternalMessagesUseCaseDTO';

export default class SearchInternalMessagesUseCase {
  async execute(userId: string, dto: SearchInternalMessagesDTO) {
    const db = getPool();
    const params: unknown[] = [userId, `%${dto.q}%`];
    const conditions: string[] = [
      `EXISTS (
         SELECT 1
         FROM internal_chat_participants icp
         WHERE icp.chat_id = m.chat_id AND icp.user_id = $1::uuid
       )`,
      `m.deleted = FALSE`,
      `(m.body ILIKE $2 OR COALESCE(m.file_name, '') ILIKE $2)`,
    ];

    if (dto.chatId) {
      params.push(dto.chatId);
      conditions.push(`m.chat_id = $${params.length}::uuid`);
    }

    const whereSql = conditions.join(' AND ');
    const offset = (dto.page - 1) * dto.pageSize;

    const countRes = await db.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total
       FROM internal_messages m
       WHERE ${whereSql}`,
      params,
    );

    const totalItems = Number(countRes.rows[0]?.total || 0);
    const dataParams = [...params, dto.pageSize, offset];

    const dataRes = await db.query(
      `SELECT
         m.id,
         m.chat_id AS "chatId",
         m.sender_id AS "senderId",
         u.username AS "senderName",
         m.body,
         m.type,
         m.timestamp,
         m.file_name AS "fileName",
         ic.is_group AS "isGroup",
         COALESCE(
           NULLIF(ic.name, ''),
           NULLIF(ic.department, ''),
           (
             SELECT partner.username
             FROM internal_chat_participants p2
             INNER JOIN users partner ON partner.id = p2.user_id
             WHERE p2.chat_id = ic.id AND p2.user_id <> $1::uuid
             LIMIT 1
           ),
           'Conversa direta'
         ) AS "chatName"
       FROM internal_messages m
       INNER JOIN internal_chats ic ON ic.id = m.chat_id
       LEFT JOIN users u ON u.id = m.sender_id
       WHERE ${whereSql}
       ORDER BY m.timestamp DESC
       LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
      dataParams,
    );

    return {
      items: dataRes.rows,
      pagination: {
        pageIndex: dto.page,
        pageSize: dto.pageSize,
        totalItems,
        totalPages: Math.ceil(totalItems / dto.pageSize),
      },
    };
  }
}
