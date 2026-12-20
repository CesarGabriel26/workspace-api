import { table, field, FieldType } from '@raymondfox/lite-orm';

@table('departments')
export class Department {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field({ unique: true })
  slug!: string;

  @field({ unique: true })
  name!: string;

  @field()
  color!: string;

  @field()
  isServiceable!: boolean;

  @field()
  isActive!: boolean;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  updatedAt!: Date;
}
