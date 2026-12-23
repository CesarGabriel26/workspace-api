import { table, field, manyToOne, oneToMany, FieldType } from '@raymondfox/lite-orm';
import { Company } from './company.entity';
import { User } from './user.entity';
import { Ticket } from './ticket.entity';
import { Client } from './client.entity';

export type TaskStatus = 'Novo' | 'Ciência' | 'Agendado' | 'Cancelado' | 'Concluído' | 'Vencido';
export type TaskCommentType = 'comment' | 'system';
export type TaskNotificationType =
  | 'assigned'
  | 'mentioned'
  | 'comment'
  | 'status_change'
  | 'transfer'
  | 'edited'
  | 'scheduled'
  | 'acknowledged';
export type TaskNotificationRole = 'assignee' | 'author' | 'mentioned' | 'previous_assignee';

@table('tasks')
export class Task {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field({ nullable: true, unique: true })
  legacyMongoId?: string | null;

  @field({ unique: true })
  taskCode!: string;

  @field()
  title!: string;

  @field()
  description!: string;

  @field({ nullable: true })
  companyId?: string | null;

  @field({ nullable: true })
  companyName?: string | null;

  @field()
  isInternal!: boolean;

  @field({ nullable: true })
  createdById?: string | null;

  @field()
  createdByName!: string;

  @field({ nullable: true })
  assignedToId?: string | null;

  @field()
  assignedToName!: string;

  @field({ type: FieldType.DATE, nullable: true })
  scheduledDate?: Date | string | null;

  @field({ nullable: true })
  scheduledTime?: string | null;

  @field({ nullable: true })
  completionDescription?: string | null;

  @field({ nullable: true })
  completedById?: string | null;

  @field({ nullable: true })
  completedByName?: string | null;

  @field({ type: FieldType.TIMESTAMP, nullable: true })
  completedAt?: Date | null;

  @field()
  status!: TaskStatus;

  @field({ nullable: true })
  ticketId?: string | null;

  @field({ nullable: true })
  clientId?: string | null;

  @field({ nullable: true })
  phoneNumber?: string | null;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  updatedAt!: Date;

  @manyToOne({
    entity: () => Company,
    localField: 'companyId',
    foreignField: 'id',
    alias: 'company',
  })
  company?: Company | null;

  @manyToOne({
    entity: () => User,
    localField: 'assignedToId',
    foreignField: 'id',
    alias: 'assignedTo',
  })
  assignedTo?: User | null;

  @manyToOne({
    entity: () => Ticket,
    localField: 'ticketId',
    foreignField: 'id',
    alias: 'ticket',
  })
  ticket?: Ticket | null;

  @manyToOne({
    entity: () => Client,
    localField: 'clientId',
    foreignField: 'id',
    alias: 'client',
  })
  client?: Client | null;

  @oneToMany({
    entity: () => TaskComment,
    localField: 'id',
    foreignField: 'taskId',
    alias: 'comments',
    sort: { createdAt: 'asc' },
  })
  comments?: TaskComment[];

  @oneToMany({
    entity: () => TaskAttachment,
    localField: 'id',
    foreignField: 'taskId',
    alias: 'attachments',
  })
  attachments?: TaskAttachment[];

  @oneToMany({
    entity: () => TaskTransfer,
    localField: 'id',
    foreignField: 'taskId',
    alias: 'transfers',
    sort: { transferredAt: 'asc' },
  })
  transfers?: TaskTransfer[];
}

@table('task_comments')
export class TaskComment {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field({ nullable: true, unique: true })
  legacyMongoId?: string | null;

  @field()
  taskId!: string;

  @field()
  comment!: string;

  @field({ nullable: true })
  createdById?: string | null;

  @field()
  createdByName!: string;

  @field()
  type!: TaskCommentType;

  @field({ type: FieldType.STRING_ARRAY })
  mentions!: string[];

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;
}

@table('task_attachments')
export class TaskAttachment {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field({ nullable: true, unique: true })
  legacyMongoId?: string | null;

  @field()
  taskId!: string;

  @field({ nullable: true })
  storageKey?: string | null;

  @field()
  fileLink!: string;

  @field()
  fileName!: string;

  @field()
  fileType!: string;

  @field({ nullable: true })
  uploadedById?: string | null;

  @field()
  uploadedByName!: string;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  uploadedAt!: Date;
}

@table('task_transfers')
export class TaskTransfer {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field()
  taskId!: string;

  @field({ nullable: true })
  fromUserId?: string | null;

  @field()
  fromUserName!: string;

  @field({ nullable: true })
  toUserId?: string | null;

  @field()
  toUserName!: string;

  @field({ nullable: true })
  comment?: string | null;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  transferredAt!: Date;
}

@table({ name: 'task_acknowledgments', primaryKeys: ['taskId', 'userId'] })
export class TaskAcknowledgment {
  @field({ primaryKey: true })
  taskId!: string;

  @field({ primaryKey: true })
  userId!: string;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  acknowledgedAt!: Date;
}

@table('task_notifications')
export class TaskNotification {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field({ nullable: true, unique: true })
  legacyMongoId?: string | null;

  @field()
  userId!: string;

  @field({ nullable: true })
  taskId?: string | null;

  @field()
  type!: TaskNotificationType;

  @field()
  role!: TaskNotificationRole;

  @field()
  message!: string;

  @field()
  read!: boolean;

  @field({ nullable: true })
  taskTitle?: string | null;

  @field({ nullable: true })
  triggeredBy?: string | null;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;
}
