import { table, field, manyToMany, manyToOne, oneToMany, FieldType } from '@raymondfox/lite-orm';
import { Company } from './company.entity';
import { Ticket } from './ticket.entity';
import { Message } from './message.entity';
import { ClientIdentity } from './client-identity.entity';

@table('clients')
export class Client {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field({ nullable: true, unique: true })
  legacyMongoId?: string | null;

  @field({ nullable: true, unique: true })
  phone?: string | null;

  @field({ nullable: true, unique: true })
  lid?: string | null;

  @field({ nullable: true })
  email?: string | null;

  @field()
  name!: string;

  @field()
  pushname!: string;

  @field()
  profilePicUrl!: string;

  @field({ nullable: true })
  avatarStorageKey?: string | null;

  @field()
  nameManuallyUpdated!: boolean;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  updatedAt!: Date;

  @manyToMany({
    entity: () => Company,
    localField: 'id',
    foreignField: 'id',
    through: 'client_companies',
    throughLocalField: 'client_id',
    throughForeignField: 'company_id',
    alias: 'companies',
  })
  companies?: Company[];

  @oneToMany({
    entity: () => ClientCompany,
    localField: 'id',
    foreignField: 'clientId',
    alias: 'companyLinks',
  })
  companyLinks?: ClientCompany[];

  @oneToMany({
    entity: () => Ticket,
    localField: 'id',
    foreignField: 'clientId',
    alias: 'tickets',
  })
  tickets?: Ticket[];

  @oneToMany({
    entity: () => Message,
    localField: 'id',
    foreignField: 'clientId',
    alias: 'messages',
  })
  messages?: Message[];

  @oneToMany({
    entity: () => ClientIdentity,
    localField: 'id',
    foreignField: 'clientId',
    alias: 'identities',
  })
  identities?: ClientIdentity[];
}

@table('client_companies')
export class ClientCompany {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field()
  clientId!: string;

  @field()
  companyId!: string;

  @field()
  isPrimary!: boolean;

  @field({ nullable: true })
  roleLabel?: string | null;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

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
  company?: Company;
}
