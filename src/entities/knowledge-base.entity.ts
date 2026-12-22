import { table, field, manyToOne, oneToMany, FieldType } from '@raymondfox/lite-orm';
import { User } from './user.entity';

export type KbVisibility = 'publico' | 'interno';
export type KbArticleStatus = 'em_edicao' | 'publicado' | 'revogado';

export const KB_VISIBILITIES: readonly KbVisibility[] = ['publico', 'interno'] as const;
export const KB_STATUSES: readonly KbArticleStatus[] = ['em_edicao', 'publicado', 'revogado'] as const;

@table('kb_categories')
export class KbCategory {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field()
  name!: string;

  @field({ unique: true })
  slug!: string;

  @field()
  description!: string;

  @field()
  sortOrder!: number;

  @field({ nullable: true, unique: true })
  legacyId?: number | null;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  updatedAt!: Date;
}

@table('kb_articles')
export class KbArticle {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field()
  documentId!: string;

  @field()
  revision!: number;

  @field({ nullable: true })
  revisedFromId?: string | null;

  @field()
  title!: string;

  @field()
  slug!: string;

  @field()
  summary!: string;

  @field({ nullable: true })
  contentStorageKey?: string | null;

  @field()
  contentText!: string;

  @field({ type: FieldType.STRING_ARRAY })
  tags!: string[];

  @field()
  categoryId!: string;

  @field()
  visibility!: KbVisibility;

  @field({ type: FieldType.STRING_ARRAY })
  allowedDepartmentIds!: string[];

  @field({ type: FieldType.STRING_ARRAY })
  allowedUserIds!: string[];

  @field({ type: FieldType.TIMESTAMP, nullable: true })
  permissionsUpdatedAt?: Date | null;

  @field()
  permissionsUpdatedBy!: string;

  @field()
  status!: KbArticleStatus;

  @field()
  author!: string;

  @field()
  createdBy!: string;

  @field({ nullable: true })
  createdById?: string | null;

  @field({ type: FieldType.TIMESTAMP, nullable: true })
  publishedAt?: Date | null;

  @field()
  publishedBy!: string;

  @field({ type: FieldType.TIMESTAMP, nullable: true })
  revokedAt?: Date | null;

  @field()
  revokedBy!: string;

  @field()
  revokeReason!: string;

  @field()
  changeNote!: string;

  @field()
  attachmentUrl!: string;

  @field()
  views!: number;

  @field({ nullable: true })
  legacyId?: number | null;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  updatedAt!: Date;

  @manyToOne({
    entity: () => KbCategory,
    localField: 'categoryId',
    foreignField: 'id',
    alias: 'category',
  })
  category?: KbCategory | null;

  @manyToOne({
    entity: () => User,
    localField: 'createdById',
    foreignField: 'id',
    alias: 'creator',
  })
  creator?: User | null;

  @oneToMany({
    entity: () => KbAttachment,
    localField: 'id',
    foreignField: 'articleId',
    alias: 'attachments',
    sort: { createdAt: 'asc' },
  })
  attachments?: KbAttachment[];
}

@table('kb_attachments')
export class KbAttachment {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field()
  articleId!: string;

  @field()
  documentId!: string;

  @field()
  storageKey!: string;

  @field()
  fileName!: string;

  @field()
  mimeType!: string;

  @field()
  sizeBytes!: number;

  @field({ nullable: true })
  uploadedById?: string | null;

  @field()
  uploadedByName!: string;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;
}

@table('kb_media')
export class KbMedia {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field({ nullable: true })
  documentId?: string | null;

  @field({ unique: true })
  storageKey!: string;

  @field()
  fileName!: string;

  @field()
  mimeType!: string;

  @field()
  sizeBytes!: number;

  @field({ nullable: true })
  uploadedById?: string | null;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;
}
