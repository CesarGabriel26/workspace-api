import { table, field, manyToOne, FieldType } from '@raymondfox/lite-orm';
import { Client } from './client.entity';
import { Channel } from './channel.entity';

export type ClientIdentityType =
  | 'whatsapp_phone'
  | 'whatsapp_lid'
  | 'webchat_visitor'
  | 'erp_user'
  | 'email'
  | 'other';

@table('client_identities')
export class ClientIdentity {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field()
  clientId!: string;

  @field()
  channelId!: string;

  @field()
  identityType!: ClientIdentityType;

  @field()
  externalId!: string;

  @field({ type: FieldType.JSONB })
  metadata!: Record<string, unknown>;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  updatedAt!: Date;

  @manyToOne({
    entity: () => Client,
    localField: 'clientId',
    foreignField: 'id',
    alias: 'client',
  })
  client?: Client;

  @manyToOne({
    entity: () => Channel,
    localField: 'channelId',
    foreignField: 'id',
    alias: 'channel',
  })
  channel?: Channel;
}
