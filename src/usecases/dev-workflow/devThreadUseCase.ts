import { randomUUID } from 'crypto';
import { getPool, getRepository } from '@raymondfox/lite-orm';
import { env } from '../../config/env';
import { DEV_REQUEST_STATUS_LABELS, DEV_STATUS_LABELS } from '../../constants/dev-workflow.constants';
import { DevAttachment, DevComment, DevThread, User } from '../../entities';
import { deleteObject, getObjectData, uploadObject } from '../../infra/storage';
import { socketEmitter } from '../../services/realtime/socket-emitter.service';
import { workNotifications } from '../../services/work-notifications.service';
import { httpError } from '../../utils/http-error.util';
import { sanitizeFileName } from '../../utils/media.util';
import { resolveMentionedUsers } from '../../utils/mentions.util';

export interface DevActor {
  userId: string;
  username: string;
}

export function extractMentions(text: string): string[] {
  const matches = text.match(/@([\p{L}0-9._-]+)/gu) || [];
  return Array.from(new Set(matches.map((m) => m.slice(1).trim()).filter(Boolean)));
}

export default class DevThreadUseCase {
  async createThread(): Promise<string> {
    const res = await getPool().query<{ id: string }>(
      `INSERT INTO dev_threads DEFAULT VALUES RETURNING id`,
    );
    return res.rows[0].id;
  }

  async addSystemEvent(
    threadId: string,
    message: string,
    actor?: DevActor,
    sourceRequestId?: string | null,
  ) {
    const created = await getRepository(DevComment).insert({
      threadId,
      sourceRequestId: sourceRequestId ?? null,
      comment: message,
      type: 'system',
      mentions: [],
      createdById: actor?.userId ?? null,
      createdByName: actor?.username ?? 'Sistema',
    });
    socketEmitter.emitToTickets('dev-thread:comment', { threadId, comment: created });
    return created;
  }

  async listComments(threadId: string) {
    const db = getPool();
    const res = await db.query(
      `SELECT
         c.id,
         c.thread_id AS "threadId",
         c.source_request_id AS "sourceRequestId",
         dr.request_code AS "sourceRequestCode",
         c.comment,
         c.type,
         c.mentions,
         c.created_by_id AS "createdById",
         c.created_by_name AS "createdByName",
         c.created_at AS "createdAt"
       FROM dev_comments c
       LEFT JOIN dev_requests dr ON dr.id = c.source_request_id
       WHERE c.thread_id = $1::uuid
       ORDER BY c.created_at ASC`,
      [threadId],
    );
    return res.rows;
  }

  async addComment(
    threadId: string,
    text: string,
    actor: DevActor,
    sourceRequestId?: string | null,
    explicitMentions?: string[],
  ) {
    const comment = (text || '').trim();
    if (!comment) {
      throw httpError(400, 'Informe o texto do comentário.', 'COMMENT_REQUIRED');
    }

    const thread = await getRepository(DevThread).findById(threadId);
    if (!thread) throw httpError(404, 'Thread de comentários não encontrada.', 'THREAD_NOT_FOUND');

    const activeUsers = await getRepository(User).find({ filters: { isActive: true } });
    const resolved = resolveMentionedUsers(comment, explicitMentions, activeUsers, actor.userId);
    const mentionedUserIds = resolved.userIds;
    const mentionLabels = resolved.usernames.length > 0 ? resolved.usernames : extractMentions(comment);

    const created = await getRepository(DevComment).insert({
      threadId,
      sourceRequestId: sourceRequestId ?? null,
      comment,
      type: 'comment',
      mentions: mentionLabels,
      createdById: actor.userId,
      createdByName: actor.username,
    });

    for (const userId of mentionedUserIds) {
      socketEmitter.emitToUser(userId, 'dev-thread:mention', {
        threadId,
        comment: created,
        mentionedBy: actor.username,
      });
    }

    const snippet = comment.length > 140 ? `${comment.slice(0, 140)}…` : comment;

    // 1) Se a thread pertence a uma demanda no Kanban, notifica seguidores, responsável, autor e mencionados
    const devRes = await getPool().query<{
      id: string;
      dev_code: string;
      title: string;
      status: string;
      assigned_to_id: string | null;
      created_by_id: string | null;
      started_at: Date | null;
      created_at: Date;
    }>(
      `SELECT id, dev_code, title, status, assigned_to_id, created_by_id, started_at, created_at
       FROM developments
       WHERE thread_id = $1::uuid
       LIMIT 1`,
      [threadId],
    );
    const dev = devRes.rows[0];
    if (dev) {
      await workNotifications.recordActivityAndNotify({
        entityType: 'development',
        entityId: dev.id,
        actionType: mentionedUserIds.length > 0 ? 'mentioned' : 'commented',
        actorId: actor.userId,
        actorName: actor.username,
        message: mentionedUserIds.length > 0 ? `Mencionou você: "${snippet}"` : `Comentou: "${snippet}"`,
        cardCode: dev.dev_code,
        cardTitle: dev.title,
        boardLabel: 'Desenvolvimento',
        listLabel: DEV_STATUS_LABELS[dev.status as keyof typeof DEV_STATUS_LABELS] || dev.status,
        startedAt: dev.started_at || dev.created_at,
        extraRecipientIds: [dev.assigned_to_id, dev.created_by_id, ...mentionedUserIds],
      });
    } else {
      // 2) Se ainda é uma Solicitação (sem demanda no Kanban), registra e notifica na central unificada
      const reqRes = await getPool().query<{
        id: string;
        request_code: string;
        title: string;
        status: string;
        assigned_to_id: string | null;
        created_by_id: string | null;
        created_at: Date;
      }>(
        `SELECT id, request_code, title, status, assigned_to_id, created_by_id, created_at
         FROM dev_requests
         WHERE thread_id = $1::uuid
         ORDER BY created_at DESC
         LIMIT 1`,
        [threadId],
      );
      const reqItem = reqRes.rows[0];
      if (reqItem) {
        await workNotifications.recordActivityAndNotify({
          entityType: 'dev_request',
          entityId: reqItem.id,
          actionType: mentionedUserIds.length > 0 ? 'mentioned' : 'commented',
          actorId: actor.userId,
          actorName: actor.username,
          message: mentionedUserIds.length > 0 ? `Mencionou você: "${snippet}"` : `Comentou: "${snippet}"`,
          cardCode: reqItem.request_code,
          cardTitle: reqItem.title,
          boardLabel: 'Solicitações',
          listLabel:
            DEV_REQUEST_STATUS_LABELS[reqItem.status as keyof typeof DEV_REQUEST_STATUS_LABELS] ||
            reqItem.status,
          startedAt: reqItem.created_at,
          extraRecipientIds: [reqItem.assigned_to_id, reqItem.created_by_id, ...mentionedUserIds],
        });
      }
    }

    socketEmitter.emitToTickets('dev-thread:comment', { threadId, comment: created });
    return created;
  }

  /**
   * Unifica comentários e anexos de uma solicitação na thread de uma demanda já existente,
   * preservando source_request_id para rastreabilidade completa.
   */
  async mergeThreadInto(fromThreadId: string, targetThreadId: string, sourceRequestId: string) {
    if (fromThreadId === targetThreadId) return;
    const db = getPool();
    await db.query(
      `UPDATE dev_comments
       SET thread_id = $1::uuid, source_request_id = COALESCE(source_request_id, $3::uuid)
       WHERE thread_id = $2::uuid`,
      [targetThreadId, fromThreadId, sourceRequestId],
    );
    await db.query(
      `UPDATE dev_attachments SET thread_id = $1::uuid WHERE thread_id = $2::uuid`,
      [targetThreadId, fromThreadId],
    );
  }

  // ---------- Anexos S3 da thread ----------

  async listAttachments(threadId: string) {
    const db = getPool();
    const res = await db.query(
      `SELECT
         id,
         thread_id AS "threadId",
         file_name AS "fileName",
         mime_type AS "mimeType",
         size_bytes AS "sizeBytes",
         uploaded_by_name AS "uploadedByName",
         created_at AS "createdAt"
       FROM dev_attachments
       WHERE thread_id = $1::uuid
       ORDER BY created_at ASC`,
      [threadId],
    );
    return res.rows.map((r) => ({
      ...r,
      sizeBytes: Number(r.sizeBytes || 0),
      url: `/api/dev-threads/${threadId}/attachments/${r.id}`,
    }));
  }

  async uploadAttachment(
    threadId: string,
    file: Express.Multer.File | undefined,
    actor: DevActor,
  ) {
    if (!file) throw httpError(400, 'Selecione um arquivo para anexar.', 'FILE_REQUIRED');
    if (!env.storage.enabled) {
      throw httpError(503, 'Armazenamento RustFS/S3 desabilitado.', 'STORAGE_DISABLED');
    }
    const thread = await getRepository(DevThread).findById(threadId);
    if (!thread) throw httpError(404, 'Thread não encontrada.', 'THREAD_NOT_FOUND');

    const safeName = sanitizeFileName(file.originalname || 'anexo');
    const storageKey = `dev/threads/${threadId}/${randomUUID().slice(0, 8)}-${safeName}`;
    const mimeType = file.mimetype || 'application/octet-stream';

    await uploadObject({
      key: storageKey,
      body: file.buffer,
      contentType: mimeType,
    });

    const created = await getRepository(DevAttachment).insert({
      threadId,
      storageKey,
      fileName: safeName,
      mimeType,
      sizeBytes: file.size || file.buffer.length,
      uploadedById: actor.userId,
      uploadedByName: actor.username,
    });

    return {
      id: created.id,
      threadId: created.threadId,
      fileName: created.fileName,
      mimeType: created.mimeType,
      sizeBytes: Number(created.sizeBytes || 0),
      uploadedByName: created.uploadedByName,
      createdAt: created.createdAt,
      url: `/api/dev-threads/${threadId}/attachments/${created.id}`,
    };
  }

  async downloadAttachment(threadId: string, attachmentId: string) {
    if (!env.storage.enabled) {
      throw httpError(503, 'Armazenamento RustFS/S3 desabilitado.', 'STORAGE_DISABLED');
    }
    const att = await getRepository(DevAttachment).findOne({
      filters: { id: attachmentId, threadId },
    });
    if (!att) throw httpError(404, 'Anexo não encontrado.', 'ATTACHMENT_NOT_FOUND');
    const s3Object = await getObjectData(att.storageKey);
    return { attachment: att, s3Object };
  }

  async deleteAttachment(threadId: string, attachmentId: string) {
    const repo = getRepository(DevAttachment);
    const att = await repo.findOne({ filters: { id: attachmentId, threadId } });
    if (!att) throw httpError(404, 'Anexo não encontrado.', 'ATTACHMENT_NOT_FOUND');
    await repo.delete({ id: attachmentId });
    if (env.storage.enabled) {
      await deleteObject(att.storageKey).catch(() => undefined);
    }
  }
}
