import { table, field, manyToOne, oneToMany, manyToMany, FieldType } from '@raymondfox/lite-orm';
import { User } from './user.entity';

export type InternalGroupKind = 'custom' | 'sector';

@table('internal_chats')
export class InternalChat {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field({ nullable: true, unique: true })
  legacyMongoId?: string | null;

  @field()
  isGroup!: boolean;

  @field({ nullable: true })
  name?: string | null;

  @field({ nullable: true })
  icon?: string | null;

  @field({ nullable: true })
  groupKind?: InternalGroupKind | null;

  @field({ nullable: true })
  department?: string | null;

  @field({ nullable: true })
  createdById?: string | null;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  updatedAt!: Date;

  @manyToOne({
    entity: () => User,
    localField: 'createdById',
    foreignField: 'id',
    alias: 'createdBy',
  })
  createdBy?: User | null;

  @manyToMany({
    entity: () => User,
    localField: 'id',
    foreignField: 'id',
    through: 'internal_chat_participants',
    throughLocalField: 'chat_id',
    throughForeignField: 'user_id',
    alias: 'participants',
  })
  participants?: User[];

  @oneToMany({
    entity: () => InternalMessage,
    localField: 'id',
    foreignField: 'chatId',
    alias: 'messages',
    sort: { timestamp: 'asc' },
  })
  messages?: InternalMessage[];
}

@table({ name: 'internal_chat_participants', primaryKeys: ['chatId', 'userId'] })
export class InternalChatParticipant {
  @field({ primaryKey: true })
  chatId!: string;

  @field({ primaryKey: true })
  userId!: string;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  joinedAt!: Date;
}

@table('internal_messages')
export class InternalMessage {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field({ nullable: true, unique: true })
  legacyMongoId?: string | null;

  @field()
  chatId!: string;

  @field({ nullable: true })
  senderId?: string | null;

  @field({ nullable: true })
  receiverId?: string | null;

  @field()
  body!: string;

  @field()
  type!: string;

  @field({ nullable: true })
  direction?: string | null;

  @field({ type: FieldType.TIMESTAMP })
  timestamp!: Date;

  @field()
  read!: boolean;

  @field()
  edited!: boolean;

  @field()
  deleted!: boolean;

  @field({ nullable: true })
  replyToMessageId?: string | null;

  @field({ nullable: true })
  mediaStorageKey?: string | null;

  @field({ nullable: true })
  fileLink?: string | null;

  @field({ nullable: true })
  fileName?: string | null;

  @field({ nullable: true })
  width?: number | null;

  @field({ nullable: true })
  height?: number | null;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @manyToOne({
    entity: () => InternalChat,
    localField: 'chatId',
    foreignField: 'id',
    alias: 'chat',
  })
  chat?: InternalChat;

  @manyToOne({
    entity: () => User,
    localField: 'senderId',
    foreignField: 'id',
    alias: 'sender',
  })
  sender?: User | null;

  @manyToOne({
    entity: () => InternalMessage,
    localField: 'replyToMessageId',
    foreignField: 'id',
    alias: 'replyToMessage',
  })
  replyToMessage?: InternalMessage | null;
}

@table({ name: 'internal_message_reads', primaryKeys: ['messageId', 'userId'] })
export class InternalMessageRead {
  @field({ primaryKey: true })
  messageId!: string;

  @field({ primaryKey: true })
  userId!: string;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  readAt!: Date;
}
