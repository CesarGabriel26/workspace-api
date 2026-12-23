import { getPool } from '@raymondfox/lite-orm';
import { socketEmitter } from './realtime/socket-emitter.service';

export const WORK_ENTITY_TYPES = [
  'development',
  'task',
  'dev_request',
  'ticket',
  'internal_channel',
] as const;

export type WorkEntityType = (typeof WORK_ENTITY_TYPES)[number];

export interface WorkWatcherUser {
  id: string;
  username: string;
}

export interface WorkActivityItem {
  id: string;
  entityType: WorkEntityType;
  entityId: string;
  actionType: string;
  actorId: string | null;
  actorName: string;
  message: string;
  metadata: Record<string, unknown>;
  createdAt: Date | string;
}

export interface WorkspaceNotificationItem {
  id: string;
  userId: string;
  entityType: WorkEntityType;
  entityId: string;
  activityId: string | null;
  cardCode: string;
  cardTitle: string;
  boardLabel: string;
  listLabel: string;
  startedAt: Date | string | null;
  actionType: string;
  actorId: string | null;
  actorName: string;
  message: string;
  read: boolean;
  readAt: Date | string | null;
  createdAt: Date | string;
}

export interface RecordActivityParams {
  entityType: WorkEntityType;
  entityId: string;
  actionType: string;
  actorId?: string | null;
  actorName: string;
  message: string;
  cardCode?: string;
  cardTitle: string;
  boardLabel: string;
  listLabel: string;
  startedAt?: Date | string | null;
  metadata?: Record<string, unknown>;
  extraRecipientIds?: Array<string | null | undefined>;
}

class WorkNotificationsService {
  async addWatcher(entityType: WorkEntityType, entityId: string, userId: string): Promise<void> {
    if (!userId || !entityId) return;
    await getPool().query(
      `INSERT INTO work_item_watchers (entity_type, entity_id, user_id)
       VALUES ($1, $2::uuid, $3::uuid)
       ON CONFLICT (entity_type, entity_id, user_id) DO NOTHING`,
      [entityType, entityId, userId],
    );
  }

  async removeWatcher(entityType: WorkEntityType, entityId: string, userId: string): Promise<void> {
    if (!userId || !entityId) return;
    await getPool().query(
      `DELETE FROM work_item_watchers
       WHERE entity_type = $1 AND entity_id = $2::uuid AND user_id = $3::uuid`,
      [entityType, entityId, userId],
    );
  }

  async isWatching(entityType: WorkEntityType, entityId: string, userId: string): Promise<boolean> {
    if (!userId || !entityId) return false;
    const res = await getPool().query(
      `SELECT 1 FROM work_item_watchers
       WHERE entity_type = $1 AND entity_id = $2::uuid AND user_id = $3::uuid
       LIMIT 1`,
      [entityType, entityId, userId],
    );
    return (res.rowCount ?? 0) > 0;
  }

  async listWatchers(entityType: WorkEntityType, entityId: string): Promise<WorkWatcherUser[]> {
    const res = await getPool().query<WorkWatcherUser>(
      `SELECT u.id, u.username
       FROM work_item_watchers w
       INNER JOIN users u ON u.id = w.user_id
       WHERE w.entity_type = $1 AND w.entity_id = $2::uuid
       ORDER BY w.created_at ASC`,
      [entityType, entityId],
    );
    return res.rows;
  }

  async getWatchersMap(entityType: WorkEntityType): Promise<Map<string, string[]>> {
    const res = await getPool().query<{ entity_id: string; user_id: string }>(
      `SELECT entity_id, user_id
       FROM work_item_watchers
       WHERE entity_type = $1`,
      [entityType],
    );
    const map = new Map<string, string[]>();
    for (const row of res.rows) {
      const list = map.get(row.entity_id) || [];
      list.push(row.user_id);
      map.set(row.entity_id, list);
    }
    return map;
  }

  async toggleWatcher(
    entityType: WorkEntityType,
    entityId: string,
    userId: string,
    desiredState?: boolean,
  ): Promise<{ watching: boolean; watchersCount: number; watchers: WorkWatcherUser[] }> {
    const currentlyWatching = await this.isWatching(entityType, entityId, userId);
    const nextState = desiredState !== undefined ? desiredState : !currentlyWatching;

    if (nextState) {
      await this.addWatcher(entityType, entityId, userId);
    } else {
      await this.removeWatcher(entityType, entityId, userId);
    }

    const watchers = await this.listWatchers(entityType, entityId);
    return {
      watching: nextState,
      watchersCount: watchers.length,
      watchers,
    };
  }

  async listActivities(
    entityType: WorkEntityType,
    entityId: string,
    limit = 30,
  ): Promise<WorkActivityItem[]> {
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 30));
    const res = await getPool().query<WorkActivityItem>(
      `SELECT
         id,
         entity_type AS "entityType",
         entity_id AS "entityId",
         action_type AS "actionType",
         actor_id AS "actorId",
         actor_name AS "actorName",
         message,
         metadata,
         created_at AS "createdAt"
       FROM work_item_activities
       WHERE entity_type = $1 AND entity_id = $2::uuid
       ORDER BY created_at DESC
       LIMIT $3`,
      [entityType, entityId, safeLimit],
    );
    return res.rows;
  }

  async recordActivityAndNotify(params: RecordActivityParams): Promise<WorkActivityItem> {
    const db = getPool();

    const actRes = await db.query<WorkActivityItem>(
      `INSERT INTO work_item_activities (
         entity_type, entity_id, action_type, actor_id, actor_name, message, metadata
       )
       VALUES ($1, $2::uuid, $3, $4::uuid, $5, $6, $7::jsonb)
       RETURNING
         id,
         entity_type AS "entityType",
         entity_id AS "entityId",
         action_type AS "actionType",
         actor_id AS "actorId",
         actor_name AS "actorName",
         message,
         metadata,
         created_at AS "createdAt"`,
      [
        params.entityType,
        params.entityId,
        params.actionType,
        params.actorId || null,
        params.actorName,
        params.message,
        JSON.stringify(params.metadata || {}),
      ],
    );
    const activity = actRes.rows[0];

    const watchersRes = await db.query<{ user_id: string }>(
      `SELECT user_id FROM work_item_watchers WHERE entity_type = $1 AND entity_id = $2::uuid`,
      [params.entityType, params.entityId],
    );

    const recipients = new Set<string>();
    for (const w of watchersRes.rows) {
      if (w.user_id && w.user_id !== params.actorId) recipients.add(w.user_id);
    }
    for (const extra of params.extraRecipientIds || []) {
      if (extra && extra !== params.actorId) recipients.add(extra);
    }

    if (recipients.size > 0) {
      for (const recipientId of recipients) {
        const notifRes = await db.query<WorkspaceNotificationItem>(
          `INSERT INTO workspace_notifications (
             user_id, entity_type, entity_id, activity_id,
             card_code, card_title, board_label, list_label, started_at,
             action_type, actor_id, actor_name, message, read
           )
           VALUES (
             $1::uuid, $2, $3::uuid, $4::uuid,
             $5, $6, $7, $8, $9,
             $10, $11::uuid, $12, $13, FALSE
           )
           RETURNING
             id,
             user_id AS "userId",
             entity_type AS "entityType",
             entity_id AS "entityId",
             activity_id AS "activityId",
             card_code AS "cardCode",
             card_title AS "cardTitle",
             board_label AS "boardLabel",
             list_label AS "listLabel",
             started_at AS "startedAt",
             action_type AS "actionType",
             actor_id AS "actorId",
             actor_name AS "actorName",
             message,
             read,
             read_at AS "readAt",
             created_at AS "createdAt"`,
          [
            recipientId,
            params.entityType,
            params.entityId,
            activity.id,
            params.cardCode || '',
            params.cardTitle,
            params.boardLabel,
            params.listLabel,
            params.startedAt || null,
            params.actionType,
            params.actorId || null,
            params.actorName,
            params.message,
          ],
        );

        const notification = notifRes.rows[0];
        if (notification) {
          socketEmitter.emitToUser(recipientId, 'workspace:notification', notification);
        }
      }
    }

    return activity;
  }

  async listUserNotifications(
    userId: string,
    options?: { unreadOnly?: boolean; limit?: number },
  ): Promise<{ items: WorkspaceNotificationItem[]; unreadCount: number }> {
    const db = getPool();
    const limit = Math.min(100, Math.max(1, Number(options?.limit) || 40));
    const whereUnread = options?.unreadOnly ? 'AND read = FALSE' : '';

    const [itemsRes, countRes] = await Promise.all([
      db.query<WorkspaceNotificationItem>(
        `SELECT
           id,
           user_id AS "userId",
           entity_type AS "entityType",
           entity_id AS "entityId",
           activity_id AS "activityId",
           card_code AS "cardCode",
           card_title AS "cardTitle",
           board_label AS "boardLabel",
           list_label AS "listLabel",
           started_at AS "startedAt",
           action_type AS "actionType",
           actor_id AS "actorId",
           actor_name AS "actorName",
           message,
           read,
           read_at AS "readAt",
           created_at AS "createdAt"
         FROM workspace_notifications
         WHERE user_id = $1::uuid ${whereUnread}
         ORDER BY created_at DESC
         LIMIT $2`,
        [userId, limit],
      ),
      db.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count
         FROM workspace_notifications
         WHERE user_id = $1::uuid AND read = FALSE`,
        [userId],
      ),
    ]);

    return {
      items: itemsRes.rows,
      unreadCount: Number(countRes.rows[0]?.count || 0),
    };
  }

  async markRead(
    userId: string,
    notificationId: string,
    read = true,
  ): Promise<WorkspaceNotificationItem | null> {
    const res = await getPool().query<WorkspaceNotificationItem>(
      `UPDATE workspace_notifications
       SET read = $3, read_at = CASE WHEN $3 THEN NOW() ELSE NULL END
       WHERE id = $1::uuid AND user_id = $2::uuid
       RETURNING
         id,
         user_id AS "userId",
         entity_type AS "entityType",
         entity_id AS "entityId",
         activity_id AS "activityId",
         card_code AS "cardCode",
         card_title AS "cardTitle",
         board_label AS "boardLabel",
         list_label AS "listLabel",
         started_at AS "startedAt",
         action_type AS "actionType",
         actor_id AS "actorId",
         actor_name AS "actorName",
         message,
         read,
         read_at AS "readAt",
         created_at AS "createdAt"`,
      [notificationId, userId, read],
    );
    return res.rows[0] || null;
  }

  async markAllRead(userId: string): Promise<number> {
    const res = await getPool().query(
      `UPDATE workspace_notifications
       SET read = TRUE, read_at = NOW()
       WHERE user_id = $1::uuid AND read = FALSE`,
      [userId],
    );
    return res.rowCount ?? 0;
  }
}

export const workNotifications = new WorkNotificationsService();
