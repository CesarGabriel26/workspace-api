import { getRepository } from '@raymondfox/lite-orm';
import { randomUUID } from 'crypto';
import {
  Task,
  TaskAcknowledgment,
  TaskAttachment,
  TaskComment,
  TaskNotification,
  TaskTransfer,
  User,
} from '../../../entities';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import { deleteObject, getObjectPresignedUrl, uploadObject } from '../../../infra/storage';
import { env } from '../../../config/env';
import { socketEmitter } from '../../../services/realtime/socket-emitter.service';
import { workNotifications } from '../../../services/work-notifications.service';
import { sanitizeFileName } from '../../../utils/media.util';
import { resolveMentionedUsers } from '../../../utils/mentions.util';

type Actor = Pick<NonNullable<AuthenticatedRequest['auth']>, 'userId' | 'username'>;
const TASK_STATUSES = ['Novo', 'Ciência', 'Agendado', 'Cancelado', 'Concluído'] as const;

function httpError(status: number, message: string, code: string) {
  return Object.assign(new Error(message), { status, code });
}

async function getTaskOrThrow(taskId: string): Promise<Task> {
  const task = await getRepository(Task).findById(taskId);
  if (!task) throw httpError(404, 'Tarefa não encontrada.', 'TASK_NOT_FOUND');
  return task;
}

function assertTaskEditable(task: Task): void {
  if (task.status === 'Concluído' || task.status === 'Cancelado') {
    throw httpError(409, 'A tarefa foi finalizada e não pode mais ser alterada.', 'TASK_FINALIZED');
  }
}

async function emitTaskEvent(
  task: Pick<Task, 'id' | 'assignedToId' | 'createdById'>,
  event: 'task:updated' | 'task:comment',
  payload: unknown,
  extraUserIds: Array<string | null | undefined> = [],
) {
  const watchers = await workNotifications.listWatchers('task', task.id);
  const recipients = Array.from(
    new Set(
      [task.assignedToId, task.createdById, ...watchers.map((w) => w.id), ...extraUserIds].filter(
        (id): id is string => Boolean(id),
      ),
    ),
  );
  if (recipients.length > 0) {
    socketEmitter.emitToUsers(recipients, event, payload);
  }
}

async function notifyUsers(
  task: Task,
  actor: Actor,
  type: TaskNotification['type'],
  message: string,
  userIds: Array<string | null | undefined>,
  role: TaskNotification['role'] = 'assignee',
) {
  const watchers = await workNotifications.listWatchers('task', task.id);
  const allCandidateIds = [...userIds, ...watchers.map((w) => w.id)];
  const recipients = [
    ...new Set(allCandidateIds.filter((id): id is string => Boolean(id) && id !== actor.userId)),
  ];

  // Registra na central unificada estilo Trello (notifica seguidores, responsável, criador e mencionados)
  await workNotifications.recordActivityAndNotify({
    entityType: 'task',
    entityId: task.id,
    actionType: type,
    actorId: actor.userId,
    actorName: actor.username,
    message,
    cardCode: task.taskCode,
    cardTitle: task.title,
    boardLabel: 'Tarefas',
    listLabel: task.status,
    startedAt: task.createdAt,
    extraRecipientIds: userIds,
  });

  if (!recipients.length) return;
  const repo = getRepository(TaskNotification);
  for (const userId of recipients) {
    const notification = await repo.insert({
      userId,
      taskId: task.id,
      type,
      role,
      message,
      read: false,
      taskTitle: task.title,
      triggeredBy: actor.username,
    });
    socketEmitter.emitToUser(userId, 'task:notification', notification);
  }
}

export default class ManageTasksUseCase {
  async get(taskId: string, viewerUserId?: string) {
    const task = await getTaskOrThrow(taskId);
    const [comments, attachments, transfers, acknowledgments, watchers, activities] =
      await Promise.all([
        getRepository(TaskComment).find({ filters: { taskId }, sort: { createdAt: 'asc' } }),
        getRepository(TaskAttachment).find({ filters: { taskId }, sort: { uploadedAt: 'asc' } }),
        getRepository(TaskTransfer).find({ filters: { taskId }, sort: { transferredAt: 'asc' } }),
        getRepository(TaskAcknowledgment).find({ filters: { taskId } }),
        workNotifications.listWatchers('task', taskId),
        workNotifications.listActivities('task', taskId, 30),
      ]);
    return {
      ...task,
      comments,
      attachments,
      transfers,
      acknowledgments,
      watchers,
      activities,
      watchersCount: watchers.length,
      isWatching: viewerUserId ? watchers.some((w) => w.id === viewerUserId) : false,
    };
  }

  async toggleWatch(taskId: string, userId: string, desiredState?: boolean) {
    await getTaskOrThrow(taskId);
    return workNotifications.toggleWatcher('task', taskId, userId, desiredState);
  }

  async update(taskId: string, input: Partial<Task> & { assignedToId?: string }, actor: Actor) {
    const current = await getTaskOrThrow(taskId);
    assertTaskEditable(current);
    const patch: Partial<Task> = {};
    for (const key of ['title', 'description', 'companyId', 'isInternal'] as const) {
      if (input[key] !== undefined) patch[key] = input[key] as never;
    }
    if (input.scheduledDate !== undefined) {
      patch.scheduledDate = input.scheduledDate ? new Date(String(input.scheduledDate).slice(0, 10) + 'T00:00:00.000Z') : null;
      if (patch.scheduledDate && current.status !== 'Concluído' && current.status !== 'Cancelado') {
        patch.status = 'Agendado';
      } else if (!patch.scheduledDate && current.status === 'Agendado') {
        const existingAcks = await getRepository(TaskAcknowledgment).find({ filters: { taskId } });
        patch.status = existingAcks.length > 0 ? 'Ciência' : 'Novo';
      }
    }
    if (input.scheduledTime !== undefined) patch.scheduledTime = input.scheduledTime || null;
    if (input.assignedToId && input.assignedToId !== current.assignedToId) {
      const user = await getRepository(User).findById(input.assignedToId);
      if (!user || !user.isActive) throw httpError(400, 'Responsável inválido ou inativo.', 'INVALID_ASSIGNEE');
      patch.assignedToId = user.id;
      patch.assignedToName = user.username;
    }
    patch.updatedAt = new Date();
    const [updated] = await getRepository(Task).update({ id: taskId }, patch);
    const result = updated ?? { ...current, ...patch };
    if (patch.assignedToId && patch.assignedToId !== current.assignedToId) {
      await notifyUsers(result, actor, 'assigned', `${actor.username} atribuiu a tarefa a você.`, [patch.assignedToId]);
    }
    await notifyUsers(result, actor, 'edited', `${actor.username} atualizou a tarefa.`, [result.assignedToId, result.createdById], 'author');
    await emitTaskEvent(result, 'task:updated', result, [current.assignedToId]);
    return result;
  }

  async updateStatus(taskId: string, status: string, completionDescription: string | undefined, actor: Actor) {
    if (!TASK_STATUSES.includes(status as (typeof TASK_STATUSES)[number])) {
      throw httpError(400, 'Status de tarefa inválido.', 'INVALID_TASK_STATUS');
    }
    const current = await getTaskOrThrow(taskId);
    assertTaskEditable(current);
    const finalized = status === 'Concluído' || status === 'Cancelado';
    const patch: Partial<Task> = {
      status: status as Task['status'],
      completionDescription: finalized ? completionDescription?.trim() || null : null,
      completedById: finalized ? actor.userId : null,
      completedByName: finalized ? actor.username : null,
      completedAt: finalized ? new Date() : null,
      updatedAt: new Date(),
    };
    const [updated] = await getRepository(Task).update({ id: taskId }, patch);
    const result = updated ?? { ...current, ...patch };
    const actionLabel =
      status === 'Concluído'
        ? `${actor.username} concluiu a tarefa`
        : status === 'Cancelado'
          ? `${actor.username} cancelou a tarefa`
          : `${actor.username} alterou o status para ${status}`;
    await getRepository(TaskComment).insert({
      taskId,
      comment: `${actionLabel}${completionDescription?.trim() ? `: ${completionDescription.trim()}` : ''}`,
      createdById: actor.userId,
      createdByName: actor.username,
      type: 'system',
      mentions: [],
    });
    await notifyUsers(result, actor, 'status_change', `${actionLabel}.`, [result.assignedToId, result.createdById], 'author');
    await emitTaskEvent(result, 'task:updated', result);
    return result;
  }

  async addComment(taskId: string, comment: string, mentions: string[], actor: Actor) {
    const task = await getTaskOrThrow(taskId);
    assertTaskEditable(task);
    const text = comment.trim();
    if (!text) throw httpError(400, 'O comentário não pode ficar vazio.', 'EMPTY_COMMENT');

    const activeUsers = await getRepository(User).find({ filters: { isActive: true } });
    const resolved = resolveMentionedUsers(text, mentions, activeUsers, actor.userId);
    const mentioned = resolved.userIds;

    const created = await getRepository(TaskComment).insert({
      taskId,
      comment: text,
      createdById: actor.userId,
      createdByName: actor.username,
      type: 'comment',
      mentions: mentioned,
    });
    const snippet = text.length > 140 ? `${text.slice(0, 140)}…` : text;
    if (mentioned.length > 0) {
      await notifyUsers(
        task,
        actor,
        'mentioned',
        `${actor.username} mencionou você: "${snippet}"`,
        [task.assignedToId, task.createdById, ...mentioned],
        'mentioned',
      );
    } else {
      await notifyUsers(
        task,
        actor,
        'comment',
        `${actor.username} comentou: "${snippet}"`,
        [task.assignedToId, task.createdById],
        'author',
      );
    }
    await emitTaskEvent(task, 'task:comment', { taskId, comment: created }, mentioned);
    return created;
  }

  async transfer(taskId: string, newAssignedToId: string, comment: string | undefined, actor: Actor) {
    const task = await getTaskOrThrow(taskId);
    assertTaskEditable(task);
    const user = await getRepository(User).findById(newAssignedToId);
    if (!user || !user.isActive) throw httpError(400, 'Responsável inválido ou inativo.', 'INVALID_ASSIGNEE');
    await getRepository(TaskTransfer).insert({
      taskId,
      fromUserId: task.assignedToId || null,
      fromUserName: task.assignedToName,
      toUserId: user.id,
      toUserName: user.username,
      comment: comment?.trim() || null,
    });
    const [updated] = await getRepository(Task).update({ id: taskId }, {
      assignedToId: user.id,
      assignedToName: user.username,
      updatedAt: new Date(),
    });
    const result = updated ?? { ...task, assignedToId: user.id, assignedToName: user.username };
    await notifyUsers(result, actor, 'transfer', `${actor.username} transferiu a tarefa para você.`, [user.id]);
    await emitTaskEvent(result, 'task:updated', result, [task.assignedToId]);
    return result;
  }

  async schedule(taskId: string, scheduledDate: string, scheduledTime: string | undefined, actor: Actor) {
    const task = await getTaskOrThrow(taskId);
    assertTaskEditable(task);
    const date = new Date(`${scheduledDate.slice(0, 10)}T00:00:00.000Z`);
    const [updated] = await getRepository(Task).update({ id: taskId }, {
      scheduledDate: date,
      scheduledTime: scheduledTime || null,
      status: 'Agendado',
      updatedAt: new Date(),
    });
    const result = updated ?? { ...task, scheduledDate: date, scheduledTime, status: 'Agendado' as const };
    await notifyUsers(result, actor, 'scheduled', `${actor.username} agendou a tarefa.`, [result.assignedToId]);
    await emitTaskEvent(result, 'task:updated', result);
    return result;
  }

  async acknowledge(taskId: string, actor: Actor) {
    const task = await getTaskOrThrow(taskId);
    assertTaskEditable(task);
    const repo = getRepository(TaskAcknowledgment);
    const existing = await repo.findOne({ filters: { taskId, userId: actor.userId } });
    const acknowledgment = existing || await repo.insert({ taskId, userId: actor.userId });

    let result = task;
    const rawStatus = task.status as string;
    if (rawStatus === 'Novo' || rawStatus === 'Hoje') {
      const [updated] = await getRepository(Task).update(
        { id: taskId },
        { status: 'Ciência', updatedAt: new Date() },
      );
      result = updated ?? { ...task, status: 'Ciência' };
      await emitTaskEvent(result, 'task:updated', result);
    }

    if (!existing) {
      await getRepository(TaskComment).insert({
        taskId,
        comment: `${actor.username} confirmou ciência da tarefa.`,
        createdById: actor.userId,
        createdByName: actor.username,
        type: 'system',
        mentions: [],
      });
      await notifyUsers(result, actor, 'acknowledged', `${actor.username} confirmou ciência da tarefa.`, [task.createdById], 'author');
    }

    return { taskId, acknowledgment, task: result };
  }

  async listNotifications(userId: string, actor: Actor, unreadOnly: boolean, page: number, pageSize: number) {
    if (actor.userId !== userId) throw httpError(403, 'Você só pode consultar suas notificações.', 'FORBIDDEN');
    const filters: Record<string, unknown> = { userId };
    if (unreadOnly) filters.read = false;
    return getRepository(TaskNotification).paginate({ page, pageSize, filters, sort: { createdAt: 'desc' } });
  }

  async markNotificationRead(notificationId: string, actor: Actor) {
    const repo = getRepository(TaskNotification);
    const item = await repo.findById(notificationId);
    if (!item || item.userId !== actor.userId) throw httpError(404, 'Notificação não encontrada.', 'NOTIFICATION_NOT_FOUND');
    const [updated] = await repo.update({ id: notificationId }, { read: true });
    return updated ?? { ...item, read: true };
  }

  async markAllNotificationsRead(userId: string, actor: Actor) {
    if (actor.userId !== userId) throw httpError(403, 'Você só pode alterar suas notificações.', 'FORBIDDEN');
    await getRepository(TaskNotification).update({ userId, read: false }, { read: true });
    return { updated: true };
  }

  async addAttachment(taskId: string, file: Express.Multer.File, actor: Actor) {
    const task = await getTaskOrThrow(taskId);
    assertTaskEditable(task);
    if (!file) throw httpError(400, 'Selecione um arquivo.', 'FILE_REQUIRED');
    if (!env.storage.enabled) throw httpError(503, 'O armazenamento de anexos não está habilitado.', 'STORAGE_DISABLED');
    const fileName = sanitizeFileName(file.originalname);
    const storageKey = `tasks/${taskId}/${randomUUID()}-${fileName}`;
    await uploadObject({ key: storageKey, body: file.buffer, contentType: file.mimetype || 'application/octet-stream' });
    const attachment = await getRepository(TaskAttachment).insert({
      taskId,
      storageKey,
      fileLink: `/api/tasks/${taskId}/attachments/${randomUUID()}/url`,
      fileName,
      fileType: file.mimetype || 'application/octet-stream',
      uploadedById: actor.userId,
      uploadedByName: actor.username,
    });
    // The URL is resolved through the authenticated endpoint below; the storage key remains private.
    await getRepository(TaskAttachment).update({ id: attachment.id }, { fileLink: `/api/tasks/${taskId}/attachments/${attachment.id}/url` });
    return attachment;
  }

  async attachmentUrl(taskId: string, attachmentId: string) {
    const attachment = await getRepository(TaskAttachment).findOne({ filters: { id: attachmentId, taskId } });
    if (!attachment?.storageKey) throw httpError(404, 'Arquivo não encontrado.', 'ATTACHMENT_NOT_FOUND');
    return { url: await getObjectPresignedUrl(attachment.storageKey) };
  }

  async removeAttachment(taskId: string, attachmentId: string) {
    assertTaskEditable(await getTaskOrThrow(taskId));
    const repo = getRepository(TaskAttachment);
    const attachment = await repo.findOne({ filters: { id: attachmentId, taskId } });
    if (!attachment) throw httpError(404, 'Anexo não encontrado.', 'ATTACHMENT_NOT_FOUND');
    if (attachment.storageKey) await deleteObject(attachment.storageKey);
    await repo.delete({ id: attachmentId });
    return { id: attachmentId, deleted: true };
  }
}
