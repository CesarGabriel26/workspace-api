import { getPool, getRepository } from '@raymondfox/lite-orm';
import slugify from 'slugify';
import { env } from '../../config/env';
import {
  InternalGroup,
  InternalGroupChannel,
  InternalGroupMessage,
  InternalGroupVisibility,
  User,
} from '../../entities';
import { getObjectData, uploadObject } from '../../infra/storage';
import { socketEmitter } from '../../services/realtime/socket-emitter.service';
import { workNotifications } from '../../services/work-notifications.service';
import { httpError } from '../../utils/http-error.util';
import { inferMessageTypeFromMime, sanitizeFileName } from '../../utils/media.util';
import { resolveMentionedUsers } from '../../utils/mentions.util';
import { isUuid } from '../releases/systemUseCase';

export interface InternalGroupActor {
  userId: string;
  username: string;
  department: string;
  role: string;
}

export interface HydratedGroupMessage {
  id: string;
  tempMessageId?: string | null;
  groupId: string;
  channelId: string;
  senderId: string | null;
  senderName: string;
  senderDepartment: string;
  body: string;
  type: string;
  replyToMessageId: string | null;
  mediaStorageKey: string | null;
  fileLink: string | null;
  fileName: string | null;
  width: number | null;
  height: number | null;
  pinned: boolean;
  edited: boolean;
  deleted: boolean;
  timestamp: Date;
  createdAt: Date;
  sender?: { id: string; username: string; department: string } | null;
  replyToMessage?: {
    id: string;
    body: string;
    type: string;
    senderId: string | null;
    senderName: string;
    deleted: boolean;
    fileName: string | null;
  } | null;
}

function makeSlug(text: string, fallbackPrefix = 'item'): string {
  const s = slugify(text || '', { lower: true, strict: true, locale: 'pt' });
  return s || `${fallbackPrefix}-${Date.now().toString(36)}`;
}

export default class InternalGroupsUseCase {
  private async assertGroupAccess(actor: InternalGroupActor, groupId: string): Promise<InternalGroup> {
    if (!isUuid(groupId)) throw httpError(404, 'Servidor não encontrado.', 'GROUP_NOT_FOUND');
    const group = await getRepository(InternalGroup).findById(groupId);
    if (!group || group.isArchived) {
      throw httpError(404, 'Servidor não encontrado.', 'GROUP_NOT_FOUND');
    }
    if (group.visibility === 'public') return group;

    const db = getPool();
    const res = await db.query(
      `SELECT 1 FROM internal_group_members WHERE group_id = $1::uuid AND user_id = $2::uuid LIMIT 1`,
      [groupId, actor.userId],
    );
    if (res.rowCount === 0 && actor.role !== 'admin') {
      throw httpError(403, 'Você não tem acesso a este servidor privado.', 'GROUP_FORBIDDEN');
    }
    return group;
  }

  private async assertChannelAccess(
    actor: InternalGroupActor,
    channelId: string,
  ): Promise<{ group: InternalGroup; channel: InternalGroupChannel }> {
    if (!isUuid(channelId)) throw httpError(404, 'Canal não encontrado.', 'CHANNEL_NOT_FOUND');
    const channel = await getRepository(InternalGroupChannel).findById(channelId);
    if (!channel || channel.isArchived) {
      throw httpError(404, 'Canal não encontrado.', 'CHANNEL_NOT_FOUND');
    }
    const group = await this.assertGroupAccess(actor, channel.groupId);
    return { group, channel };
  }

  private async getRecipientUserIds(group: InternalGroup): Promise<string[]> {
    const db = getPool();
    if (group.visibility === 'public') {
      const res = await db.query<{ id: string }>(`SELECT id FROM users WHERE is_active = TRUE`);
      return res.rows.map((r) => r.id);
    }
    const res = await db.query<{ user_id: string }>(
      `SELECT user_id FROM internal_group_members WHERE group_id = $1::uuid`,
      [group.id],
    );
    return res.rows.map((r) => r.user_id);
  }

  async listGroups(userId: string, isAdmin = false) {
    const db = getPool();
    const res = await db.query(
      `
      SELECT
        g.id,
        g.name,
        g.slug,
        g.description,
        g.icon,
        g.color,
        g.department_id AS "departmentId",
        g.visibility,
        g.position,
        g.created_by_id AS "createdById",
        g.created_at AS "createdAt",
        g.updated_at AS "updatedAt",
        COALESCE(
          (
            SELECT array_agg(gm.user_id ORDER BY gm.joined_at ASC)
            FROM internal_group_members gm
            WHERE gm.group_id = g.id
          ),
          ARRAY[]::uuid[]
        ) AS "memberIds",
        COALESCE(
          (
            SELECT jsonb_agg(
              jsonb_build_object(
                'id', c.id,
                'groupId', c.group_id,
                'name', c.name,
                'slug', c.slug,
                'topic', c.topic,
                'isDefault', c.is_default,
                'position', c.position,
                'unreadCount', (
                  SELECT COUNT(*)::int
                  FROM internal_group_messages m
                  LEFT JOIN internal_group_channel_reads r
                    ON r.channel_id = c.id AND r.user_id = $1::uuid
                  WHERE m.channel_id = c.id
                    AND m.deleted = FALSE
                    AND (m.sender_id IS NULL OR m.sender_id <> $1::uuid)
                    AND m.timestamp > COALESCE(r.last_read_at, '1970-01-01'::timestamptz)
                ),
                'pinnedCount', (
                  SELECT COUNT(*)::int
                  FROM internal_group_messages pm
                  WHERE pm.channel_id = c.id AND pm.pinned = TRUE AND pm.deleted = FALSE
                ),
                'lastMessage', (
                  SELECT jsonb_build_object(
                    'id', lm.id,
                    'senderId', lm.sender_id,
                    'senderName', COALESCE(NULLIF(lm.sender_name, ''), su.username, 'Equipe'),
                    'body', lm.body,
                    'type', lm.type,
                    'timestamp', lm.timestamp,
                    'deleted', lm.deleted,
                    'fileName', lm.file_name
                  )
                  FROM internal_group_messages lm
                  LEFT JOIN users su ON su.id = lm.sender_id
                  WHERE lm.channel_id = c.id
                  ORDER BY lm.timestamp DESC, lm.id DESC
                  LIMIT 1
                )
              )
              ORDER BY c.is_default DESC, c.position ASC, c.name ASC
            )
            FROM internal_group_channels c
            WHERE c.group_id = g.id AND c.is_archived = FALSE
          ),
          '[]'::jsonb
        ) AS channels
      FROM internal_groups g
      WHERE g.is_archived = FALSE
        AND (
          g.visibility = 'public'
          OR $2::boolean = TRUE
          OR EXISTS (
            SELECT 1 FROM internal_group_members gm
            WHERE gm.group_id = g.id AND gm.user_id = $1::uuid
          )
        )
      ORDER BY g.position ASC, g.name ASC
      `,
      [userId, isAdmin],
    );

    return res.rows.map((g: any) => {
      const channels = Array.isArray(g.channels) ? g.channels : [];
      const unreadCount = channels.reduce(
        (sum: number, ch: any) => sum + Number(ch.unreadCount || 0),
        0,
      );
      return {
        ...g,
        channels,
        unreadCount,
      };
    });
  }

  async createGroup(
    actor: InternalGroupActor,
    input: {
      name: string;
      description?: string;
      icon?: string;
      color?: string;
      visibility?: InternalGroupVisibility;
      departmentId?: string | null;
      memberIds?: string[];
    },
  ) {
    const name = (input.name || '').trim();
    if (!name) throw httpError(400, 'Informe o nome do servidor/grupo.', 'GROUP_NAME_REQUIRED');

    const db = getPool();
    let slug = makeSlug(name, 'grupo');
    const slugCheck = await db.query(`SELECT 1 FROM internal_groups WHERE slug = $1`, [slug]);
    if ((slugCheck.rowCount ?? 0) > 0) {
      slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
    }

    const posRes = await db.query<{ maxPos: number }>(
      `SELECT COALESCE(MAX(position), 0)::int AS "maxPos" FROM internal_groups`,
    );

    const visibility: InternalGroupVisibility =
      input.visibility === 'private' ? 'private' : 'public';

    const group = await getRepository(InternalGroup).insert({
      name,
      slug,
      description: (input.description || '').trim(),
      icon: (input.icon || 'forum').trim(),
      color: (input.color || '#3b82f6').trim(),
      departmentId: input.departmentId && isUuid(input.departmentId) ? input.departmentId : null,
      visibility,
      position: (posRes.rows[0]?.maxPos ?? 0) + 1,
      isArchived: false,
      createdById: actor.userId,
    });

    await getRepository(InternalGroupChannel).insert({
      groupId: group.id,
      name: 'geral',
      slug: 'geral',
      topic: `Canal principal de ${name}`,
      isDefault: true,
      position: 0,
      isArchived: false,
      createdById: actor.userId,
    });

    await db.query(
      `INSERT INTO internal_group_members (group_id, user_id, role) VALUES ($1::uuid, $2::uuid, 'owner') ON CONFLICT DO NOTHING`,
      [group.id, actor.userId],
    );

    if (Array.isArray(input.memberIds) && input.memberIds.length > 0) {
      const validIds = Array.from(
        new Set(input.memberIds.filter((id) => isUuid(id) && id !== actor.userId)),
      );
      for (const memberId of validIds) {
        await db.query(
          `INSERT INTO internal_group_members (group_id, user_id, role) VALUES ($1::uuid, $2::uuid, 'member') ON CONFLICT DO NOTHING`,
          [group.id, memberId],
        );
      }
    }

    const recipients = await this.getRecipientUserIds(group);
    socketEmitter.emitToUsers(recipients, 'internal-group:updated', { groupId: group.id });

    const list = await this.listGroups(actor.userId, actor.role === 'admin');
    return list.find((g: any) => g.id === group.id);
  }

  async updateGroup(
    actor: InternalGroupActor,
    groupId: string,
    input: Partial<{
      name: string;
      description: string;
      icon: string;
      color: string;
      visibility: InternalGroupVisibility;
      isArchived: boolean;
      memberIds: string[];
    }>,
  ) {
    const group = await this.assertGroupAccess(actor, groupId);
    const previousRecipients = await this.getRecipientUserIds(group);
    const patch: Record<string, unknown> = {};
    if (input.name !== undefined && input.name.trim()) patch.name = input.name.trim();
    if (input.description !== undefined) patch.description = input.description.trim();
    if (input.icon !== undefined && input.icon.trim()) patch.icon = input.icon.trim();
    if (input.color !== undefined && input.color.trim()) patch.color = input.color.trim();
    if (input.visibility === 'public' || input.visibility === 'private') {
      patch.visibility = input.visibility;
    }
    if (input.isArchived !== undefined) patch.isArchived = Boolean(input.isArchived);

    if (Object.keys(patch).length > 0) {
      await getRepository(InternalGroup).update({ id: group.id }, patch);
    }

    if (Array.isArray(input.memberIds)) {
      const db = getPool();
      const desiredIds = new Set(input.memberIds.filter((id) => isUuid(id)));
      desiredIds.add(actor.userId);
      if (group.createdById && isUuid(group.createdById)) {
        desiredIds.add(group.createdById);
      }
      const idArray = Array.from(desiredIds);
      await db.query(
        `DELETE FROM internal_group_members
          WHERE group_id = $1::uuid
            AND NOT (user_id = ANY($2::uuid[]))`,
        [group.id, idArray],
      );
      for (const memberId of idArray) {
        const role = memberId === group.createdById ? 'owner' : 'member';
        await db.query(
          `INSERT INTO internal_group_members (group_id, user_id, role)
           VALUES ($1::uuid, $2::uuid, $3)
           ON CONFLICT (group_id, user_id) DO NOTHING`,
          [group.id, memberId, role],
        );
      }
    }

    const updated = (await getRepository(InternalGroup).findById(group.id)) || group;
    const nextRecipients = await this.getRecipientUserIds(updated);
    const recipients = Array.from(new Set([...previousRecipients, ...nextRecipients]));
    socketEmitter.emitToUsers(recipients, 'internal-group:updated', { groupId: group.id });

    const list = await this.listGroups(actor.userId, actor.role === 'admin');
    return list.find((g: any) => g.id === group.id) || null;
  }

  async createChannel(
    actor: InternalGroupActor,
    groupId: string,
    input: { name: string; topic?: string },
  ) {
    const group = await this.assertGroupAccess(actor, groupId);
    const rawName = (input.name || '').trim().replace(/^#+/, '').trim();
    if (!rawName) throw httpError(400, 'Informe o nome do canal.', 'CHANNEL_NAME_REQUIRED');

    const db = getPool();
    let slug = makeSlug(rawName, 'canal');
    const exists = await db.query(
      `SELECT 1 FROM internal_group_channels WHERE group_id = $1::uuid AND slug = $2`,
      [group.id, slug],
    );
    if ((exists.rowCount ?? 0) > 0) {
      slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
    }

    const posRes = await db.query<{ maxPos: number }>(
      `SELECT COALESCE(MAX(position), 0)::int AS "maxPos" FROM internal_group_channels WHERE group_id = $1::uuid`,
      [group.id],
    );

    const channel = await getRepository(InternalGroupChannel).insert({
      groupId: group.id,
      name: rawName.toLowerCase().replace(/\s+/g, '-').slice(0, 80),
      slug,
      topic: (input.topic || '').trim(),
      isDefault: false,
      position: (posRes.rows[0]?.maxPos ?? 0) + 1,
      isArchived: false,
      createdById: actor.userId,
    });

    const recipients = await this.getRecipientUserIds(group);
    socketEmitter.emitToUsers(recipients, 'internal-group:updated', {
      groupId: group.id,
      channelId: channel.id,
    });

    return {
      id: channel.id,
      groupId: channel.groupId,
      name: channel.name,
      slug: channel.slug,
      topic: channel.topic,
      isDefault: channel.isDefault,
      position: channel.position,
      unreadCount: 0,
      pinnedCount: 0,
      lastMessage: null,
    };
  }

  async updateChannel(
    actor: InternalGroupActor,
    groupId: string,
    channelId: string,
    input: Partial<{ name: string; topic: string; isArchived: boolean }>,
  ) {
    const { group, channel } = await this.assertChannelAccess(actor, channelId);
    if (channel.groupId !== groupId) {
      throw httpError(404, 'Canal não pertence a este servidor.', 'CHANNEL_MISMATCH');
    }
    const patch: Record<string, unknown> = {};
    if (input.name !== undefined && input.name.trim()) {
      patch.name = input.name.trim().replace(/^#+/, '').toLowerCase().replace(/\s+/g, '-').slice(0, 80);
    }
    if (input.topic !== undefined) patch.topic = input.topic.trim();
    if (input.isArchived !== undefined && !channel.isDefault) {
      patch.isArchived = Boolean(input.isArchived);
    }
    if (Object.keys(patch).length > 0) {
      await getRepository(InternalGroupChannel).update({ id: channel.id }, patch);
    }
    const recipients = await this.getRecipientUserIds(group);
    socketEmitter.emitToUsers(recipients, 'internal-group:updated', {
      groupId: group.id,
      channelId: channel.id,
    });
    return { updated: true };
  }

  async listMessages(
    actor: InternalGroupActor,
    channelId: string,
    params: { limit: number; before?: string },
  ) {
    await this.assertChannelAccess(actor, channelId);
    const db = getPool();

    let beforeTs: Date | null = null;
    if (params.before && isUuid(params.before)) {
      const ref = await db.query<{ timestamp: Date }>(
        `SELECT timestamp FROM internal_group_messages WHERE id = $1::uuid AND channel_id = $2::uuid`,
        [params.before, channelId],
      );
      beforeTs = ref.rows[0]?.timestamp ?? null;
    }

    const res = await db.query(
      `
      SELECT
        m.id,
        m.group_id AS "groupId",
        m.channel_id AS "channelId",
        m.sender_id AS "senderId",
        COALESCE(NULLIF(m.sender_name, ''), u.username, 'Equipe') AS "senderName",
        COALESCE(NULLIF(m.sender_department, ''), u.department, '') AS "senderDepartment",
        m.body,
        m.type,
        m.reply_to_message_id AS "replyToMessageId",
        m.media_storage_key AS "mediaStorageKey",
        m.file_link AS "fileLink",
        m.file_name AS "fileName",
        m.width,
        m.height,
        m.pinned,
        m.edited,
        m.deleted,
        m.timestamp,
        m.created_at AS "createdAt",
        CASE WHEN u.id IS NOT NULL THEN jsonb_build_object(
          'id', u.id,
          'username', u.username,
          'department', u.department
        ) ELSE NULL END AS sender,
        CASE WHEN rm.id IS NOT NULL THEN jsonb_build_object(
          'id', rm.id,
          'body', rm.body,
          'type', rm.type,
          'senderId', rm.sender_id,
          'senderName', COALESCE(NULLIF(rm.sender_name, ''), ru.username, 'Equipe'),
          'deleted', rm.deleted,
          'fileName', rm.file_name
        ) ELSE NULL END AS "replyToMessage"
      FROM internal_group_messages m
      LEFT JOIN users u ON u.id = m.sender_id
      LEFT JOIN internal_group_messages rm ON rm.id = m.reply_to_message_id
      LEFT JOIN users ru ON ru.id = rm.sender_id
      WHERE m.channel_id = $1::uuid
        ${beforeTs ? 'AND m.timestamp < $3' : ''}
      ORDER BY m.timestamp DESC, m.id DESC
      LIMIT $2
      `,
      beforeTs ? [channelId, params.limit + 1, beforeTs] : [channelId, params.limit + 1],
    );

    const hasMore = res.rows.length > params.limit;
    const slice = (hasMore ? res.rows.slice(0, params.limit) : res.rows).reverse();

    return {
      items: slice as HydratedGroupMessage[],
      pagination: {
        hasMore,
        oldestMessageId: slice[0]?.id ?? null,
      },
    };
  }

  async listPinnedMessages(actor: InternalGroupActor, channelId: string) {
    await this.assertChannelAccess(actor, channelId);
    const db = getPool();
    const res = await db.query(
      `
      SELECT
        m.id,
        m.group_id AS "groupId",
        m.channel_id AS "channelId",
        m.sender_id AS "senderId",
        COALESCE(NULLIF(m.sender_name, ''), u.username, 'Equipe') AS "senderName",
        COALESCE(NULLIF(m.sender_department, ''), u.department, '') AS "senderDepartment",
        m.body,
        m.type,
        m.file_name AS "fileName",
        m.timestamp
      FROM internal_group_messages m
      LEFT JOIN users u ON u.id = m.sender_id
      WHERE m.channel_id = $1::uuid AND m.pinned = TRUE AND m.deleted = FALSE
      ORDER BY m.timestamp DESC
      LIMIT 30
      `,
      [channelId],
    );
    return res.rows;
  }

  async sendMessage(
    actor: InternalGroupActor,
    channelId: string,
    input: {
      body?: string;
      type?: string;
      replyToMessageId?: string | null;
      tempMessageId?: string | null;
      ptt?: boolean;
      width?: number;
      height?: number;
    },
    file?: Express.Multer.File,
  ): Promise<HydratedGroupMessage> {
    const { group, channel } = await this.assertChannelAccess(actor, channelId);
    const db = getPool();

    const body = (input.body || '').trim();
    if (!body && !file) {
      throw httpError(400, 'Informe o texto da mensagem ou anexe um arquivo.', 'EMPTY_MESSAGE');
    }

    let mediaStorageKey: string | null = null;
    let fileName: string | null = null;
    let messageType = input.type || 'text';

    if (file) {
      fileName = sanitizeFileName(file.originalname);
      const mimeType = file.mimetype || 'application/octet-stream';
      messageType = input.type || inferMessageTypeFromMime(mimeType, input.ptt);
      mediaStorageKey = `internal-groups/${group.id}/${channel.id}/${Date.now()}-${fileName}`;

      if (env.storage.enabled) {
        await uploadObject({
          key: mediaStorageKey,
          body: file.buffer,
          contentType: mimeType,
        });
      }
    }

    const msgRepo = getRepository(InternalGroupMessage);
    const created = await msgRepo.insert({
      groupId: group.id,
      channelId: channel.id,
      senderId: actor.userId,
      senderName: actor.username,
      senderDepartment: actor.department || '',
      body,
      type: messageType,
      replyToMessageId:
        input.replyToMessageId && isUuid(input.replyToMessageId) ? input.replyToMessageId : null,
      mediaStorageKey,
      fileLink: null,
      fileName,
      width: input.width ?? null,
      height: input.height ?? null,
      pinned: false,
      edited: false,
      deleted: false,
      timestamp: new Date(),
    });

    if (file) {
      const fileLink = `/api/internal-groups/messages/${created.id}/media`;
      await msgRepo.update({ id: created.id }, { fileLink });
      created.fileLink = fileLink;
    }

    await Promise.all([
      db.query(
        `INSERT INTO internal_group_channel_reads (channel_id, user_id, last_read_at)
         VALUES ($1::uuid, $2::uuid, NOW())
         ON CONFLICT (channel_id, user_id) DO UPDATE SET last_read_at = NOW()`,
        [channel.id, actor.userId],
      ),
      db.query(`UPDATE internal_group_channels SET updated_at = NOW() WHERE id = $1::uuid`, [
        channel.id,
      ]),
      db.query(`UPDATE internal_groups SET updated_at = NOW() WHERE id = $1::uuid`, [group.id]),
    ]);

    let replyToMessage: HydratedGroupMessage['replyToMessage'] = null;
    if (created.replyToMessageId) {
      const r = await msgRepo.findById(created.replyToMessageId);
      if (r) {
        replyToMessage = {
          id: r.id,
          body: r.body,
          type: r.type,
          senderId: r.senderId ?? null,
          senderName: r.senderName || 'Equipe',
          deleted: r.deleted,
          fileName: r.fileName ?? null,
        };
      }
    }

    const hydrated: HydratedGroupMessage = {
      id: created.id,
      tempMessageId: input.tempMessageId || null,
      groupId: group.id,
      channelId: channel.id,
      senderId: actor.userId,
      senderName: actor.username,
      senderDepartment: actor.department || '',
      body: created.body,
      type: created.type,
      replyToMessageId: created.replyToMessageId ?? null,
      mediaStorageKey: created.mediaStorageKey ?? null,
      fileLink: created.fileLink ?? null,
      fileName: created.fileName ?? null,
      width: created.width ?? null,
      height: created.height ?? null,
      pinned: false,
      edited: false,
      deleted: false,
      timestamp: created.timestamp,
      createdAt: created.createdAt,
      sender: {
        id: actor.userId,
        username: actor.username,
        department: actor.department || '',
      },
      replyToMessage,
    };

    const recipients = await this.getRecipientUserIds(group);
    socketEmitter.emitToUsers(recipients, 'internal-group:message-received', {
      groupId: group.id,
      channelId: channel.id,
      message: hydrated,
    });

    // Notifica usuários mencionados com @ no canal (respeitando quem tem acesso ao servidor)
    if (body.includes('@') && recipients.length > 0) {
      const recipientSet = new Set(recipients);
      const activeUsers = await getRepository(User).find({ filters: { isActive: true } });
      const eligibleUsers = activeUsers.filter((u) => recipientSet.has(u.id));
      const { userIds: mentionedIds } = resolveMentionedUsers(
        body,
        undefined,
        eligibleUsers,
        actor.userId,
      );
      if (mentionedIds.length > 0) {
        const snippet = body.length > 140 ? `${body.slice(0, 140)}…` : body;
        await workNotifications
          .recordActivityAndNotify({
            entityType: 'internal_channel',
            entityId: channel.id,
            actionType: 'mentioned',
            actorId: actor.userId,
            actorName: actor.username,
            message: `Mencionou você em #${channel.name}: "${snippet}"`,
            cardCode: `#${channel.name}`,
            cardTitle: `${group.name} · #${channel.name}`,
            boardLabel: 'Chat Interno',
            listLabel: `#${channel.name}`,
            startedAt: created.timestamp,
            extraRecipientIds: mentionedIds,
          })
          .catch(() => undefined);
      }
    }

    return hydrated;
  }

  async markChannelRead(actor: InternalGroupActor, channelId: string) {
    const { group, channel } = await this.assertChannelAccess(actor, channelId);
    const db = getPool();
    await db.query(
      `INSERT INTO internal_group_channel_reads (channel_id, user_id, last_read_at)
       VALUES ($1::uuid, $2::uuid, NOW())
       ON CONFLICT (channel_id, user_id) DO UPDATE SET last_read_at = NOW()`,
      [channel.id, actor.userId],
    );
    socketEmitter.emitToUser(actor.userId, 'internal-group:channel-read', {
      groupId: group.id,
      channelId: channel.id,
    });
    return { groupId: group.id, channelId: channel.id, read: true };
  }

  async editMessage(actor: InternalGroupActor, messageId: string, body: string) {
    if (!isUuid(messageId)) throw httpError(404, 'Mensagem não encontrada.', 'MESSAGE_NOT_FOUND');
    const repo = getRepository(InternalGroupMessage);
    const msg = await repo.findById(messageId);
    if (!msg) throw httpError(404, 'Mensagem não encontrada.', 'MESSAGE_NOT_FOUND');
    const { group } = await this.assertChannelAccess(actor, msg.channelId);

    if (msg.senderId !== actor.userId) {
      throw httpError(403, 'Você só pode editar suas próprias mensagens.', 'MESSAGE_FORBIDDEN');
    }
    const clean = (body || '').trim();
    if (!clean) throw httpError(400, 'A mensagem não pode ficar vazia.', 'EMPTY_MESSAGE');

    await repo.update({ id: msg.id }, { body: clean, edited: true });
    const recipients = await this.getRecipientUserIds(group);
    socketEmitter.emitToUsers(recipients, 'internal-group:message-updated', {
      groupId: msg.groupId,
      channelId: msg.channelId,
      messageId: msg.id,
      body: clean,
    });
    return { ...msg, body: clean, edited: true };
  }

  async deleteMessage(actor: InternalGroupActor, messageId: string) {
    if (!isUuid(messageId)) throw httpError(404, 'Mensagem não encontrada.', 'MESSAGE_NOT_FOUND');
    const repo = getRepository(InternalGroupMessage);
    const msg = await repo.findById(messageId);
    if (!msg) throw httpError(404, 'Mensagem não encontrada.', 'MESSAGE_NOT_FOUND');
    const { group } = await this.assertChannelAccess(actor, msg.channelId);

    if (msg.senderId !== actor.userId && actor.role !== 'admin') {
      throw httpError(403, 'Você só pode apagar suas próprias mensagens.', 'MESSAGE_FORBIDDEN');
    }

    await repo.update({ id: msg.id }, { deleted: true, pinned: false });
    const recipients = await this.getRecipientUserIds(group);
    socketEmitter.emitToUsers(recipients, 'internal-group:message-deleted', {
      groupId: msg.groupId,
      channelId: msg.channelId,
      messageId: msg.id,
    });
    return { id: msg.id, deleted: true };
  }

  async togglePin(actor: InternalGroupActor, messageId: string) {
    if (!isUuid(messageId)) throw httpError(404, 'Mensagem não encontrada.', 'MESSAGE_NOT_FOUND');
    const repo = getRepository(InternalGroupMessage);
    const msg = await repo.findById(messageId);
    if (!msg || msg.deleted) throw httpError(404, 'Mensagem não encontrada.', 'MESSAGE_NOT_FOUND');
    const { group } = await this.assertChannelAccess(actor, msg.channelId);

    const nextPinned = !msg.pinned;
    await repo.update({ id: msg.id }, { pinned: nextPinned });
    const recipients = await this.getRecipientUserIds(group);
    socketEmitter.emitToUsers(recipients, 'internal-group:message-pinned', {
      groupId: msg.groupId,
      channelId: msg.channelId,
      messageId: msg.id,
      pinned: nextPinned,
    });
    return { id: msg.id, pinned: nextPinned };
  }

  async getMessageMedia(actor: InternalGroupActor, messageId: string, range?: string) {
    if (!isUuid(messageId)) throw httpError(404, 'Mídia não encontrada.', 'MEDIA_NOT_FOUND');
    const msg = await getRepository(InternalGroupMessage).findById(messageId);
    if (!msg?.mediaStorageKey || !env.storage.enabled) {
      throw httpError(404, 'Arquivo de mídia não encontrado.', 'MEDIA_NOT_FOUND');
    }
    await this.assertChannelAccess(actor, msg.channelId);
    const s3Object = await getObjectData(msg.mediaStorageKey, range);
    return {
      fileName: msg.fileName || 'arquivo',
      s3Object,
    };
  }

  async searchMessages(
    actor: InternalGroupActor,
    dto: { q: string; groupId?: string; channelId?: string; page: number; pageSize: number },
  ) {
    const db = getPool();
    const params: unknown[] = [actor.userId, actor.role === 'admin', `%${dto.q}%`];
    const conditions: string[] = [
      `g.is_archived = FALSE`,
      `c.is_archived = FALSE`,
      `m.deleted = FALSE`,
      `(g.visibility = 'public' OR $2::boolean = TRUE OR EXISTS (SELECT 1 FROM internal_group_members gm WHERE gm.group_id = g.id AND gm.user_id = $1::uuid))`,
      `(m.body ILIKE $3 OR COALESCE(m.file_name, '') ILIKE $3)`,
    ];

    if (dto.groupId && isUuid(dto.groupId)) {
      params.push(dto.groupId);
      conditions.push(`m.group_id = $${params.length}::uuid`);
    }
    if (dto.channelId && isUuid(dto.channelId)) {
      params.push(dto.channelId);
      conditions.push(`m.channel_id = $${params.length}::uuid`);
    }

    const whereSql = conditions.join(' AND ');
    const offset = (dto.page - 1) * dto.pageSize;

    const countRes = await db.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total
       FROM internal_group_messages m
       INNER JOIN internal_groups g ON g.id = m.group_id
       INNER JOIN internal_group_channels c ON c.id = m.channel_id
       WHERE ${whereSql}`,
      params,
    );

    const totalItems = Number(countRes.rows[0]?.total || 0);
    const dataParams = [...params, dto.pageSize, offset];

    const dataRes = await db.query(
      `SELECT
         m.id,
         m.group_id AS "groupId",
         g.name AS "groupName",
         g.color AS "groupColor",
         m.channel_id AS "channelId",
         c.name AS "channelName",
         m.sender_id AS "senderId",
         COALESCE(NULLIF(m.sender_name, ''), u.username, 'Equipe') AS "senderName",
         COALESCE(NULLIF(m.sender_department, ''), u.department, '') AS "senderDepartment",
         m.body,
         m.type,
         m.timestamp,
         m.file_name AS "fileName"
       FROM internal_group_messages m
       INNER JOIN internal_groups g ON g.id = m.group_id
       INNER JOIN internal_group_channels c ON c.id = m.channel_id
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
