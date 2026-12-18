import { table, field, manyToOne, oneToMany, FieldType } from '@raymondfox/lite-orm';
import { User } from './user.entity';

export type AiChatRole = 'user' | 'assistant';

@table('ai_chats')
export class AiChat {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field({ nullable: true, unique: true })
  legacyMongoId?: string | null;

  @field({ unique: true })
  userId!: string;

  @field({ type: FieldType.TIMESTAMP })
  lastUpdated!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @manyToOne({
    entity: () => User,
    localField: 'userId',
    foreignField: 'id',
    alias: 'user',
  })
  user?: User;

  @oneToMany({
    entity: () => AiChatMessage,
    localField: 'id',
    foreignField: 'aiChatId',
    alias: 'messages',
    sort: { timestamp: 'asc' },
  })
  messages?: AiChatMessage[];
}

@table('ai_chat_messages')
export class AiChatMessage {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field()
  aiChatId!: string;

  @field()
  role!: AiChatRole;

  @field()
  content!: string;

  @field({ type: FieldType.TIMESTAMP })
  timestamp!: Date;

  @manyToOne({
    entity: () => AiChat,
    localField: 'aiChatId',
    foreignField: 'id',
    alias: 'aiChat',
  })
  aiChat?: AiChat;
}
