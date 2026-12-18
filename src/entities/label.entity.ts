import { table, field, manyToOne, FieldType } from '@raymondfox/lite-orm';
import { Ticket } from './ticket.entity';

@table('labels')
export class Label {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field({ nullable: true, unique: true })
  legacyMongoId?: string | null;

  @field({ unique: true })
  name!: string;

  @field()
  color!: string;

  @field()
  createdBy!: string;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  updatedAt!: Date;
}

@table({ name: 'ticket_labels', primaryKeys: ['ticketId', 'labelId'] })
export class TicketLabel {
  @field({ primaryKey: true })
  ticketId!: string;

  @field({ primaryKey: true })
  labelId!: string;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @manyToOne({
    entity: () => Ticket,
    localField: 'ticketId',
    foreignField: 'id',
    alias: 'ticket',
  })
  ticket?: Ticket;

  @manyToOne({
    entity: () => Label,
    localField: 'labelId',
    foreignField: 'id',
    alias: 'label',
  })
  label?: Label;
}
