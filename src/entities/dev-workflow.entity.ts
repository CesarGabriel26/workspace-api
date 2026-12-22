import { table, field, FieldType } from '@raymondfox/lite-orm';

export type AvailabilityStage = 'development' | 'testing' | 'production';
export type SystemType = 'executable' | 'web' | 'api' | 'mobile' | 'library' | 'database' | 'other';
export type DevItemType = 'bug' | 'improvement' | 'legislative';
export type DevPriority = 'low' | 'medium' | 'high' | 'urgent';
export type DevRequestStatus =
  | 'nova'
  | 'em_analise'
  | 'aguardando_cliente'
  | 'aprovada'
  | 'recusada'
  | 'concluida';
export type DevelopmentStatus =
  | 'backlog'
  | 'backlog_refinado'
  | 'em_progresso'
  | 'pausado'
  | 'a_testar'
  | 'em_teste'
  | 'a_liberar'
  | 'em_producao'
  | 'conferido'
  | 'entregas_versoes';
export type DevRelationType = 'blocks' | 'relates_to' | 'duplicates';
export type DevCommentType = 'comment' | 'system';

@table('systems')
export class SystemEntity {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field({ nullable: true, unique: true })
  legacyId?: number | null;

  @field({ unique: true })
  code!: string;

  @field()
  name!: string;

  @field({ unique: true })
  slug!: string;

  @field()
  type!: SystemType;

  @field({ nullable: true })
  parentSystemId?: string | null;

  @field()
  isScripts!: boolean;

  @field()
  availability!: AvailabilityStage;

  @field()
  color!: string;

  @field()
  description!: string;

  @field()
  isActive!: boolean;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  updatedAt!: Date;
}

@table('system_versions')
export class SystemVersion {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field()
  systemId!: string;

  @field()
  major!: number;

  @field()
  minor!: number;

  @field()
  patch!: number;

  @field()
  build!: number;

  @field()
  versionString!: string;

  @field()
  numericVersion!: number;

  @field()
  availability!: AvailabilityStage;

  @field()
  summary!: string;

  @field({ type: FieldType.TIMESTAMP, nullable: true })
  releasedAt?: Date | null;

  @field({ nullable: true })
  artifactStorageKey?: string | null;

  @field({ nullable: true })
  artifactFileName?: string | null;

  @field()
  artifactSizeBytes!: number;

  @field({ nullable: true })
  artifactMimeType?: string | null;

  @field({ nullable: true })
  createdById?: string | null;

  @field()
  createdByName!: string;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  updatedAt!: Date;
}

@table('release_packages')
export class ReleasePackage {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field({ generated: true })
  packageNumber!: number;

  @field()
  systemId!: string;

  @field()
  title!: string;

  @field()
  description!: string;

  @field()
  availability!: AvailabilityStage;

  @field({ type: FieldType.DATE })
  releaseDate!: Date | string;

  @field({ type: FieldType.TIMESTAMP, nullable: true })
  publishedAt?: Date | null;

  @field()
  releaseNotes!: string;

  @field({ type: FieldType.JSONB })
  checklist!: Array<{ id: string; label: string; done: boolean }>;

  @field({ nullable: true })
  kbArticleId?: string | null;

  @field({ nullable: true })
  createdById?: string | null;

  @field()
  createdByName!: string;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  updatedAt!: Date;
}

@table('release_package_items')
export class ReleasePackageItem {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field()
  packageId!: string;

  @field()
  systemId!: string;

  @field()
  systemVersionId!: string;

  @field()
  notes!: string;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;
}

@table('dev_threads')
export class DevThread {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;
}

@table('developments')
export class Development {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field({ unique: true })
  devCode!: string;

  @field()
  threadId!: string;

  @field({ nullable: true })
  parentId?: string | null;

  @field()
  isBlockingParent!: boolean;

  @field()
  title!: string;

  @field()
  description!: string;

  @field()
  type!: DevItemType;

  @field()
  priority!: DevPriority;

  @field()
  status!: DevelopmentStatus;

  @field()
  position!: number;

  @field()
  systemId!: string;

  @field()
  moduleName!: string;

  @field({ nullable: true })
  targetPackageId?: string | null;

  @field({ nullable: true })
  targetSystemVersionId?: string | null;

  @field({ nullable: true })
  assignedToId?: string | null;

  @field()
  assignedToName!: string;

  @field({ nullable: true })
  createdById?: string | null;

  @field()
  createdByName!: string;

  @field()
  branchName!: string;

  @field()
  prUrl!: string;

  @field({ type: FieldType.DATE, nullable: true })
  dueDate?: Date | string | null;

  @field({ type: FieldType.TIMESTAMP, nullable: true })
  startedAt?: Date | null;

  @field({ type: FieldType.TIMESTAMP, nullable: true })
  completedAt?: Date | null;

  @field({ type: FieldType.STRING_ARRAY })
  labels!: string[];

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  updatedAt!: Date;
}

@table('dev_requests')
export class DevRequest {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field({ unique: true })
  requestCode!: string;

  @field()
  threadId!: string;

  @field()
  title!: string;

  @field()
  description!: string;

  @field()
  type!: DevItemType;

  @field()
  priority!: DevPriority;

  @field()
  status!: DevRequestStatus;

  @field()
  systemId!: string;

  @field()
  moduleName!: string;

  @field()
  reportedVersion!: string;

  @field({ nullable: true })
  companyId?: string | null;

  @field({ nullable: true })
  companyName?: string | null;

  @field()
  isInternal!: boolean;

  @field({ nullable: true })
  ticketId?: string | null;

  @field({ nullable: true })
  clientId?: string | null;

  @field({ nullable: true })
  createdById?: string | null;

  @field()
  createdByName!: string;

  @field({ nullable: true })
  assignedToId?: string | null;

  @field()
  assignedToName!: string;

  @field({ nullable: true })
  developmentId?: string | null;

  @field()
  rejectionReason!: string;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  updatedAt!: Date;
}

@table('development_relations')
export class DevelopmentRelation {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field()
  sourceDevId!: string;

  @field()
  targetDevId!: string;

  @field()
  relationType!: DevRelationType;

  @field({ nullable: true })
  createdById?: string | null;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;
}

@table('dev_comments')
export class DevComment {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field()
  threadId!: string;

  @field({ nullable: true })
  sourceRequestId?: string | null;

  @field()
  comment!: string;

  @field()
  type!: DevCommentType;

  @field({ type: FieldType.STRING_ARRAY })
  mentions!: string[];

  @field({ nullable: true })
  createdById?: string | null;

  @field()
  createdByName!: string;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;
}

@table('dev_attachments')
export class DevAttachment {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field()
  threadId!: string;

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

@table('dev_checklist_items')
export class DevChecklistItem {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field()
  developmentId!: string;

  @field()
  label!: string;

  @field()
  completed!: boolean;

  @field()
  position!: number;

  @field({ nullable: true })
  completedByName?: string | null;

  @field({ type: FieldType.TIMESTAMP, nullable: true })
  completedAt?: Date | null;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;
}
