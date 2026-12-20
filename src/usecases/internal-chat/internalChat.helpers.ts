import { getPool, getRepository } from '@raymondfox/lite-orm';
import { Department, InternalChat } from '../../entities';
import { AuthenticatedRequest } from '../../middleware/auth.middleware';
import { presenceStore } from '../../services/realtime/socket-emitter.service';
import { httpError } from '../../utils/http-error.util';

export interface InternalChatActor {
  userId: string;
  username: string;
  department: string;
}

export interface HydratedInternalMessage {
  id: string;
  tempMessageId?: string | null;
  chatId: string;
  senderId: string | null;
  receiverId: string | null;
  body: string;
  type: string;
  direction: string | null;
  timestamp: Date;
  read: boolean;
  edited: boolean;
  deleted: boolean;
  replyToMessageId: string | null;
  mediaStorageKey: string | null;
  fileLink: string | null;
  fileName: string | null;
  width: number | null;
  height: number | null;
  createdAt: Date;
  sender?: { id: string; username: string; department: string } | null;
  replyToMessage?: {
    id: string;
    body: string;
    type: string;
    senderId: string | null;
    deleted: boolean;
    fileName: string | null;
  } | null;
}

export function getInternalChatActor(req: AuthenticatedRequest): InternalChatActor {
  return {
    userId: req.auth!.userId,
    username: req.auth!.username,
    department: req.auth!.department,
  };
}

/** Garante que exista 1 grupo de setor para cada departamento ativo de atendimento. */
export async function ensureSectorGroups(): Promise<void> {
  const pool = getPool();
  const departments = await getRepository(Department).find({
    filters: { isActive: true, isServiceable: true },
  });

  for (const dept of departments) {
    await pool.query(
      `
      INSERT INTO internal_chats (is_group, name, group_kind, department)
      SELECT TRUE, $1::varchar, 'sector', $2::varchar
      WHERE NOT EXISTS (
        SELECT 1 FROM internal_chats
        WHERE is_group = TRUE AND group_kind = 'sector' AND LOWER(department) = LOWER($2::text)
      )
      `,
      [dept.name, dept.name],
    );
  }
}

export async function assertInternalChatAccess(
  actor: InternalChatActor,
  chatId: string,
): Promise<InternalChat> {
  const chat = await getRepository(InternalChat).findById(chatId);
  if (!chat) {
    throw httpError(404, 'Conversa não encontrada.', 'CHAT_NOT_FOUND');
  }

  if (chat.isGroup && chat.groupKind === 'sector') {
    return chat;
  }

  const pool = getPool();
  const part = await pool.query(
    `SELECT 1 FROM internal_chat_participants WHERE chat_id = $1 AND user_id = $2 LIMIT 1`,
    [chatId, actor.userId],
  );
  if (part.rowCount === 0) {
    throw httpError(403, 'Você não participa desta conversa.', 'CHAT_FORBIDDEN');
  }

  return chat;
}

export async function getInternalChatRecipientUserIds(chat: InternalChat): Promise<string[]> {
  const pool = getPool();
  if (chat.isGroup && chat.groupKind === 'sector') {
    const users = await pool.query<{ id: string }>(`SELECT id FROM users WHERE is_active = TRUE`);
    return users.rows.map((r) => r.id);
  }

  const parts = await pool.query<{ user_id: string }>(
    `SELECT user_id FROM internal_chat_participants WHERE chat_id = $1`,
    [chat.id],
  );
  return parts.rows.map((r) => r.user_id);
}

export async function queryHydratedInternalChats(userId: string, chatId?: string) {
  const pool = getPool();
  const res = await pool.query(
    `
    SELECT
      c.id,
      c.is_group AS "isGroup",
      c.name,
      c.icon,
      c.group_kind AS "groupKind",
      c.department,
      c.created_by_id AS "createdById",
      c.created_at AS "createdAt",
      c.updated_at AS "updatedAt",
      COALESCE(
        (
          SELECT jsonb_agg(
            jsonb_build_object(
              'id', u.id,
              'username', u.username,
              'email', u.email,
              'department', u.department,
              'isOnline', u.is_online,
              'userStatus', u.user_status
            )
            ORDER BY u.username ASC
          )
          FROM internal_chat_participants p
          JOIN users u ON u.id = p.user_id
          WHERE p.chat_id = c.id
        ),
        '[]'::jsonb
      ) AS participants,
      (
        SELECT jsonb_build_object(
          'id', m.id,
          'chatId', m.chat_id,
          'senderId', m.sender_id,
          'body', m.body,
          'type', m.type,
          'timestamp', m.timestamp,
          'deleted', m.deleted,
          'fileName', m.file_name,
          'senderUsername', su.username
        )
        FROM internal_messages m
        LEFT JOIN users su ON su.id = m.sender_id
        WHERE m.chat_id = c.id
        ORDER BY m.timestamp DESC, m.id DESC
        LIMIT 1
      ) AS "lastMessage",
      (
        SELECT COUNT(*)::int
        FROM internal_messages m
        LEFT JOIN internal_message_reads r
          ON r.message_id = m.id AND r.user_id = $1
        WHERE m.chat_id = c.id
          AND m.deleted = FALSE
          AND (m.sender_id IS NULL OR m.sender_id <> $1)
          AND r.user_id IS NULL
      ) AS "unreadCount"
    FROM internal_chats c
    WHERE
      (
        (c.is_group = TRUE AND c.group_kind = 'sector')
        OR EXISTS (
          SELECT 1 FROM internal_chat_participants p
          WHERE p.chat_id = c.id AND p.user_id = $1
        )
      )
      ${chatId ? 'AND c.id = $2' : ''}
    ORDER BY COALESCE(
      (SELECT MAX(m.timestamp) FROM internal_messages m WHERE m.chat_id = c.id),
      c.updated_at,
      c.created_at
    ) DESC
    `,
    chatId ? [userId, chatId] : [userId],
  );

  const onlineIds = new Set(presenceStore.getOnlineUserIds());
  return res.rows.map((row: any) => ({
    ...row,
    participants: Array.isArray(row.participants)
      ? row.participants.map((u: any) => ({
          ...u,
          isOnline: onlineIds.has(u.id) || Boolean(u.isOnline),
        }))
      : [],
  }));
}
