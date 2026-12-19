import { table, field, oneToMany, manyToOne, FieldType } from '@raymondfox/lite-orm';

export interface BusinessHoursDay {
  weekday: number;
  isOpen: boolean;
  start: string;
  end: string;
}

@table('quick_replies')
export class QuickReply {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field({ nullable: true, unique: true })
  legacyMongoId?: string | null;

  @field({ unique: true })
  shortcut!: string;

  @field()
  title!: string;

  @field()
  message!: string;

  @field()
  createdBy!: string;

  @field({ nullable: true })
  updatedBy?: string | null;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  updatedAt!: Date;
}

@table('close_reasons')
export class CloseReason {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field({ nullable: true, unique: true })
  legacyMongoId?: string | null;

  @field({ unique: true })
  reason!: string;

  @field()
  isActive!: boolean;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  updatedAt!: Date;

  @oneToMany({
    entity: () => CloseReasonActivity,
    localField: 'id',
    foreignField: 'closeReasonId',
    alias: 'activities',
  })
  activities?: CloseReasonActivity[];
}

@table('close_reason_activities')
export class CloseReasonActivity {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field()
  closeReasonId!: string;

  @field()
  activity!: string;

  @manyToOne({
    entity: () => CloseReason,
    localField: 'closeReasonId',
    foreignField: 'id',
    alias: 'closeReason',
  })
  closeReason?: CloseReason;
}

@table('business_hours')
export class BusinessHours {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field({ nullable: true, unique: true })
  legacyMongoId?: string | null;

  @field()
  timezone!: string;

  @field({ type: FieldType.JSONB })
  days!: BusinessHoursDay[];

  @field({ type: FieldType.STRING_ARRAY })
  holidays!: string[];

  @field()
  updatedBy!: string;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  updatedAt!: Date;
}

@table('bot_messages')
export class BotMessage {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field({ nullable: true, unique: true })
  legacyMongoId?: string | null;

  @field({ nullable: true })
  channelId?: string | null;

  @field()
  key!: string;

  @field()
  content!: string;

  @field()
  isEnabled!: boolean;

  @field()
  updatedBy!: string;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  updatedAt!: Date;
}

@table('bot_menu_options')
export class BotMenuOption {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field({ nullable: true, unique: true })
  legacyMongoId?: string | null;

  @field({ nullable: true })
  channelId?: string | null;

  @field()
  optionKey!: string;

  @field()
  label!: string;

  @field()
  department!: string;

  @field()
  replyContent!: string;

  @field()
  sortOrder!: number;

  @field()
  isEnabled!: boolean;

  @field()
  updatedBy!: string;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  updatedAt!: Date;
}
