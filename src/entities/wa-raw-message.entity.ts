import { table, field, FieldType } from '@raymondfox/lite-orm';

@table('wa_raw_messages')
export class WaRawMessage {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field({ unique: true })
  waMessageId!: string;

  @field()
  chatJid!: string;

  @field()
  fromMe!: boolean;

  @field()
  hasMedia!: boolean;

  @field({ nullable: true })
  mediaType?: string | null;

  @field({ type: FieldType.JSONB })
  rawPayload!: Record<string, unknown>;

  @field({ type: FieldType.TIMESTAMP })
  expiresAt!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;
}
