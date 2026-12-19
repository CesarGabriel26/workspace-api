import { table, field, manyToOne, FieldType } from '@raymondfox/lite-orm';
import { Channel } from './channel.entity';

@table('raw_messages')
export class RawMessage {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field()
  providerMessageId!: string;

  @field()
  channelId!: string;

  @field()
  conversationKey!: string;

  @field()
  isOutbound!: boolean;

  @field()
  hasMedia!: boolean;

  @field({ nullable: true })
  contentType?: string | null;

  @field({ type: FieldType.JSONB })
  rawPayload!: Record<string, unknown>;

  @field({ type: FieldType.TIMESTAMP })
  expiresAt!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @manyToOne({
    entity: () => Channel,
    localField: 'channelId',
    foreignField: 'id',
    alias: 'channel',
  })
  channel?: Channel;
}
