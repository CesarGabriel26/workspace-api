import { table, field, manyToMany, oneToMany, FieldType } from '@raymondfox/lite-orm';
import { Client, ClientCompany } from './client.entity';
import { Ticket } from './ticket.entity';

@table('companies')
export class Company {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field({ nullable: true, unique: true })
  legacyMongoId?: string | null;

  @field({ nullable: true, unique: true })
  code?: string | null;

  @field()
  name!: string;

  @field({ nullable: true })
  tradeName?: string | null;

  @field({ nullable: true })
  cnpj?: string | null;

  @field({ nullable: true })
  address?: string | null;

  @field({ type: FieldType.STRING_ARRAY })
  contacts!: string[];

  @field({ nullable: true })
  technicalSheet?: string | null;

  @field({ nullable: true })
  technicalSheetUpdatedBy?: string | null;

  @field({ type: FieldType.TIMESTAMP, nullable: true })
  technicalSheetUpdatedAt?: Date | null;

  @field({ type: FieldType.JSONB })
  externalSystemData!: Record<string, unknown>;

  @field()
  isActive!: boolean;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  updatedAt!: Date;

  @manyToMany({
    entity: () => Client,
    localField: 'id',
    foreignField: 'id',
    through: 'client_companies',
    throughLocalField: 'company_id',
    throughForeignField: 'client_id',
    alias: 'clients',
  })
  clients?: Client[];

  @oneToMany({
    entity: () => ClientCompany,
    localField: 'id',
    foreignField: 'companyId',
    alias: 'clientLinks',
  })
  clientLinks?: ClientCompany[];

  @oneToMany({
    entity: () => Ticket,
    localField: 'id',
    foreignField: 'companyId',
    alias: 'tickets',
  })
  tickets?: Ticket[];
}
