import { table, field, manyToOne, oneToMany, manyToMany, FieldType } from '@raymondfox/lite-orm';
import { Client } from './client.entity';
import { Company } from './company.entity';
import { Department } from './department.entity';
import { User } from './user.entity';
import { Message } from './message.entity';
import { Label } from './label.entity';
import { Channel } from './channel.entity';

export type TicketResolutionStatus = 'resolvido' | 'nao_resolvido' | 'em_andamento';

@table('tickets')
export class Ticket {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field({ nullable: true, unique: true })
  legacyMongoId?: string | null;

  @field({ generated: true, unique: true })
  code!: number;

  @field()
  clientId!: string;

  @field()
  channelId!: string;

  @field({ nullable: true })
  companyId?: string | null;

  @field({ nullable: true })
  phoneNumber?: string | null;

  @field({ nullable: true })
  contactIdentifier?: string | null;

  @field({ type: FieldType.JSONB })
  originMetadata!: Record<string, unknown>;

  @field({ nullable: true })
  departmentId?: string | null;

  @field()
  department!: string;

  @field()
  status!: string;

  @field()
  unreadCount!: number;

  @field({ nullable: true })
  acceptedById?: string | null;

  @field({ nullable: true })
  acceptedByName?: string | null;

  @field({ nullable: true })
  closedById?: string | null;

  @field({ nullable: true })
  closedByName?: string | null;

  @field({ type: FieldType.TIMESTAMP })
  openedAt!: Date;

  @field({ type: FieldType.TIMESTAMP, nullable: true })
  closedAt?: Date | null;

  @field({ nullable: true })
  closeReason?: string | null;

  @field({ nullable: true })
  closeActivity?: string | null;

  @field({ nullable: true })
  resolutionStatus?: TicketResolutionStatus | null;

  @field({ nullable: true })
  obs?: string | null;

  @field()
  isHibernated!: boolean;

  @field({ type: FieldType.SMALLINT_ARRAY })
  notifiedLevels!: number[];

  @field()
  invalidOptionCount!: number;

  @field({ type: FieldType.TIMESTAMP, nullable: true })
  awayNotifiedAt?: Date | null;

  @field({ type: FieldType.TIMESTAMP, nullable: true })
  unassignedDepartmentNotifiedAt?: Date | null;

  @field({ type: FieldType.TIMESTAMP, nullable: true })
  waitingDepartmentNotifiedAt?: Date | null;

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
    entity: () => Company,
    localField: 'companyId',
    foreignField: 'id',
    alias: 'company',
  })
  company?: Company | null;

  @manyToOne({
    entity: () => Channel,
    localField: 'channelId',
    foreignField: 'id',
    alias: 'channel',
  })
  channel?: Channel;

  @manyToOne({
    entity: () => Department,
    localField: 'departmentId',
    foreignField: 'id',
    alias: 'departmentRef',
  })
  departmentRef?: Department | null;

  @manyToOne({
    entity: () => User,
    localField: 'acceptedById',
    foreignField: 'id',
    alias: 'acceptedBy',
  })
  acceptedBy?: User | null;

  @manyToOne({
    entity: () => User,
    localField: 'closedById',
    foreignField: 'id',
    alias: 'closedBy',
  })
  closedBy?: User | null;

  @oneToMany({
    entity: () => Message,
    localField: 'id',
    foreignField: 'ticketId',
    alias: 'messages',
    sort: { timestamp: 'asc' },
  })
  messages?: Message[];

  @manyToMany({
    entity: () => Label,
    localField: 'id',
    foreignField: 'id',
    through: 'ticket_labels',
    throughLocalField: 'ticket_id',
    throughForeignField: 'label_id',
    alias: 'labels',
  })
  labels?: Label[];
}
