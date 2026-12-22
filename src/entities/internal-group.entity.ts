import { table, field, FieldType } from '@raymondfox/lite-orm';

export type InternalGroupVisibility = 'public' | 'private';
export type InternalGroupMemberRole = 'owner' | 'member';

@table('internal_groups')
export class InternalGroup {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field()
  name!: string;

  @field({ unique: true })
  slug!: string;

  @field()
  description!: string;

  @field()
  icon!: string;

  @field()
  color!: string;

  @field({ nullable: true })
  departmentId?: string | null;

  @field()
  visibility!: InternalGroupVisibility;

  @field()
  position!: number;

  @field()
  isArchived!: boolean;

  @field({ nullable: true })
  createdById?: string | null;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  updatedAt!: Date;
}

@table('internal_group_channels')
export class InternalGroupChannel {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field()
  groupId!: string;

  @field()
  name!: string;

  @field()
  slug!: string;

  @field()
  topic!: string;

  @field()
  isDefault!: boolean;

  @field()
  position!: number;

  @field()
  isArchived!: boolean;

  @field({ nullable: true })
  createdById?: string | null;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  updatedAt!: Date;
}

@table({ name: 'internal_group_members', primaryKeys: ['groupId', 'userId'] })
export class InternalGroupMember {
  @field({ primaryKey: true })
  groupId!: string;

  @field({ primaryKey: true })
  userId!: string;

  @field()
  role!: InternalGroupMemberRole;

  @field()
  muted!: boolean;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  joinedAt!: Date;
}

@table('internal_group_messages')
export class InternalGroupMessage {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field()
  groupId!: string;

  @field()
  channelId!: string;

  @field({ nullable: true })
  senderId?: string | null;

  @field()
  senderName!: string;

  @field()
  senderDepartment!: string;

  @field()
  body!: string;

  @field()
  type!: string;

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

  @field()
  pinned!: boolean;

  @field()
  edited!: boolean;

  @field()
  deleted!: boolean;

  @field({ type: FieldType.TIMESTAMP })
  timestamp!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;
}

@table({ name: 'internal_group_channel_reads', primaryKeys: ['channelId', 'userId'] })
export class InternalGroupChannelRead {
  @field({ primaryKey: true })
  channelId!: string;

  @field({ primaryKey: true })
  userId!: string;

  @field({ type: FieldType.TIMESTAMP })
  lastReadAt!: Date;
}
