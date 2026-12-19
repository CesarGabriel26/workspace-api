import { table, field, manyToOne, FieldType } from '@raymondfox/lite-orm';
import { Ticket } from './ticket.entity';
import { Client } from './client.entity';
import { User } from './user.entity';
import { Channel } from './channel.entity';

export interface InteractiveButtonData {
  kind: 'copy' | 'url' | 'call' | 'reply' | 'pix';
  label: string;
  value?: string;
  subLabel?: string;
}

export interface InteractiveData {
  kind: 'pix' | 'payment' | 'order' | 'interactive' | 'buttons' | 'template' | 'list' | 'unhandled';
  title?: string;
  subtitle?: string;
  body?: string;
  footer?: string;
  amount?: string;
  merchantName?: string;
  referenceId?: string;
  pixKey?: string;
  pixKeyType?: string;
  pixCode?: string;
  paymentUrl?: string;
  buttons?: InteractiveButtonData[];
}

export interface VCardContact {
  name: string;
  phoneNumber: string;
}

export interface ExternalAdReplyData {
  title?: string;
  body?: string;
  mediaType?: number;
  thumbnailUrl?: string;
  mediaUrl?: string;
  thumbnail?: string;
  sourceUrl?: string;
  sourceId?: string;
  sourceType?: string;
}

export type MessageVisibility = 'public' | 'internal';

@table('messages')
export class Message {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field({ nullable: true, unique: true })
  legacyMongoId?: string | null;

  @field({ nullable: true })
  ticketId?: string | null;

  @field()
  channelId!: string;

  @field()
  clientId!: string;

  @field({ nullable: true })
  senderUserId?: string | null;

  @field({ nullable: true, unique: true })
  waMessageId?: string | null;

  @field({ nullable: true })
  providerMessageId?: string | null;

  @field({ nullable: true })
  tempMessageId?: string | null;

  @field()
  body!: string;

  @field()
  type!: string;

  @field()
  direction!: string;

  @field()
  visibility!: MessageVisibility;

  @field({ type: FieldType.TIMESTAMP })
  timestamp!: Date;

  @field({ nullable: true })
  status?: string | null;

  @field()
  delivered!: boolean;

  @field()
  read!: boolean;

  @field({ nullable: true })
  replyToMessageId?: string | null;

  @field({ nullable: true })
  replyToWaMessageId?: string | null;

  @field({ nullable: true })
  replyToProviderMessageId?: string | null;

  @field({ nullable: true })
  forwardedFromMessageId?: string | null;

  @field()
  isForwarded!: boolean;

  @field()
  edited!: boolean;

  @field({ type: FieldType.TIMESTAMP, nullable: true })
  editedAt?: Date | null;

  @field()
  deleted!: boolean;

  @field({ type: FieldType.TIMESTAMP, nullable: true })
  deletedAt?: Date | null;

  @field()
  hasMedia!: boolean;

  @field({ nullable: true })
  mediaStorageKey?: string | null;

  @field({ nullable: true })
  fileLink?: string | null;

  @field({ nullable: true })
  fileName?: string | null;

  @field({ nullable: true })
  mimeType?: string | null;

  @field({ nullable: true })
  fileSize?: number | null;

  @field({ nullable: true })
  width?: number | null;

  @field({ nullable: true })
  height?: number | null;

  @field({ nullable: true })
  notes?: string | null;

  @field({ nullable: true })
  transferredFrom?: string | null;

  @field({ nullable: true })
  transferredTo?: string | null;

  @field({ nullable: true })
  targetUser?: string | null;

  @field({ type: FieldType.JSONB, nullable: true })
  vcard?: VCardContact | VCardContact[] | null;

  @field({ type: FieldType.JSONB, nullable: true })
  externalAdReply?: ExternalAdReplyData | null;

  @field({ type: FieldType.JSONB, nullable: true })
  interactiveData?: InteractiveData | null;

  @field({ type: FieldType.JSONB })
  metadata!: Record<string, unknown>;

  @field({ nullable: true })
  botMessageKey?: string | null;

  @field({ nullable: true })
  transcription?: string | null;

  @field()
  transcriptionLoading!: boolean;

  @field({ nullable: true })
  imageAnalysis?: string | null;

  @field()
  imageAnalysisLoading!: boolean;

  @field({ nullable: true })
  pdfText?: string | null;

  @field()
  pdfTextLoading!: boolean;

  @field({ nullable: true })
  pdfSummary?: string | null;

  @field()
  pdfSummaryLoading!: boolean;

  @field({ type: FieldType.TSVECTOR, generated: true })
  searchVector?: string;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  updatedAt!: Date;

  @manyToOne({
    entity: () => Ticket,
    localField: 'ticketId',
    foreignField: 'id',
    alias: 'ticket',
  })
  ticket?: Ticket | null;

  @manyToOne({
    entity: () => Client,
    localField: 'clientId',
    foreignField: 'id',
    alias: 'client',
  })
  client?: Client;

  @manyToOne({
    entity: () => User,
    localField: 'senderUserId',
    foreignField: 'id',
    alias: 'senderUser',
  })
  senderUser?: User | null;

  @manyToOne({
    entity: () => Channel,
    localField: 'channelId',
    foreignField: 'id',
    alias: 'channel',
  })
  channel?: Channel;

  @manyToOne({
    entity: () => Message,
    localField: 'replyToMessageId',
    foreignField: 'id',
    alias: 'replyToMessage',
  })
  replyToMessage?: Message | null;

  @manyToOne({
    entity: () => Message,
    localField: 'forwardedFromMessageId',
    foreignField: 'id',
    alias: 'forwardedFromMessage',
  })
  forwardedFromMessage?: Message | null;
}
