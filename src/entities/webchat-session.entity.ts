import { table, field, manyToOne, FieldType } from '@raymondfox/lite-orm';
import { Channel } from './channel.entity';
import { Client } from './client.entity';
import { Company } from './company.entity';

@table('webchat_sessions')
export class WebchatSession {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field()
  channelId!: string;

  @field()
  clientId!: string;

  @field({ nullable: true })
  companyId?: string | null;

  @field()
  visitorKey!: string;

  @field({ unique: true })
  tokenHash!: string;

  @field({ nullable: true })
  systemSlug?: string | null;

  @field({ nullable: true })
  originUrl?: string | null;

  @field()
  userAgent!: string;

  @field()
  ipAddress!: string;

  @field()
  isVerified!: boolean;

  @field({ type: FieldType.JSONB })
  metadata!: Record<string, unknown>;

  @field({ type: FieldType.TIMESTAMP })
  lastSeenAt!: Date;

  @field({ type: FieldType.TIMESTAMP })
  expiresAt!: Date;

  @field({ type: FieldType.TIMESTAMP, nullable: true })
  revokedAt?: Date | null;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  updatedAt!: Date;

  @manyToOne({
    entity: () => Channel,
    localField: 'channelId',
    foreignField: 'id',
    alias: 'channel',
  })
  channel?: Channel;

  @manyToOne({
    entity: () => Client,
    localField: 'clientId',
    foreignField: 'id',
    alias: 'client',
  })
  client?: Client;

  @manyToOne({
    entity: () => Company,
    localField: 'companyId',
    foreignField: 'id',
    alias: 'company',
  })
  company?: Company | null;
}
