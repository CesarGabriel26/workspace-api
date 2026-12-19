import { table, field, FieldType } from '@raymondfox/lite-orm';

export type ChannelType = 'whatsapp' | 'webchat' | 'email' | 'other';

@table('channels')
export class Channel {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field({ unique: true })
  key!: string;

  @field()
  name!: string;

  @field()
  type!: ChannelType;

  @field()
  isActive!: boolean;

  @field({ type: FieldType.JSONB })
  settings!: Record<string, unknown>;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  updatedAt!: Date;
}