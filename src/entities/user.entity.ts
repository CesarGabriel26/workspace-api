import { table, field, manyToOne, oneToMany, FieldType } from '@raymondfox/lite-orm';
import { Department } from './department.entity';

export type UserStatus = 'online' | 'away' | 'offline';
export type PushDeviceType = 'mobile' | 'desktop';

@table('users')
export class User {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field({ nullable: true, unique: true })
  legacyMongoId?: string | null;

  @field({ unique: true })
  username!: string;

  @field({ nullable: true, unique: true })
  email?: string | null;

  @field()
  passwordHash!: string;

  @field({ nullable: true })
  departmentId?: string | null;

  @field()
  department!: string;

  @field()
  role!: string;

  @field()
  signatureEnabled!: boolean;

  @field()
  whatsappEnabled!: boolean;

  @field()
  phoneNumber!: string;

  @field()
  notifyOnDuty!: boolean;

  @field()
  notifyOnBusinessHours!: boolean;

  @field()
  webPushNotifyOnDuty!: boolean;

  @field()
  webPushNotifyOnBusinessHours!: boolean;

  @field()
  notifyClientMessages!: boolean;

  @field()
  isOnline!: boolean;

  @field()
  userStatus!: UserStatus;

  @field({ type: FieldType.TIMESTAMP })
  lastSeen!: Date;

  @field()
  isReset!: boolean;

  @field()
  isActive!: boolean;

  @field()
  isEmailAllowed!: boolean;

  @field()
  createdBy!: string;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  updatedAt!: Date;

  @manyToOne({
    entity: () => Department,
    localField: 'departmentId',
    foreignField: 'id',
    alias: 'departmentRef',
  })
  departmentRef?: Department | null;

  @oneToMany({
    entity: () => UserSession,
    localField: 'id',
    foreignField: 'userId',
    alias: 'sessions',
  })
  sessions?: UserSession[];

  @oneToMany({
    entity: () => UserPushToken,
    localField: 'id',
    foreignField: 'userId',
    alias: 'pushTokens',
  })
  pushTokens?: UserPushToken[];

  @oneToMany({
    entity: () => UserWebPushSubscription,
    localField: 'id',
    foreignField: 'userId',
    alias: 'webPushSubscriptions',
  })
  webPushSubscriptions?: UserWebPushSubscription[];
}

@table('user_sessions')
export class UserSession {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field()
  userId!: string;

  @field({ unique: true })
  token!: string;

  @field()
  deviceInfo!: string;

  @field()
  ipAddress!: string;

  @field()
  userAgent!: string;

  @field()
  sessionName!: string;

  @field({ type: FieldType.TIMESTAMP })
  loginTime!: Date;

  @field({ type: FieldType.TIMESTAMP })
  lastActivity!: Date;

  @field({ type: FieldType.TIMESTAMP, nullable: true })
  revokedAt?: Date | null;

  @manyToOne({
    entity: () => User,
    localField: 'userId',
    foreignField: 'id',
    alias: 'user',
  })
  user?: User;
}

@table('user_push_tokens')
export class UserPushToken {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field()
  userId!: string;

  @field()
  token!: string;

  @field()
  platform!: string;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @manyToOne({
    entity: () => User,
    localField: 'userId',
    foreignField: 'id',
    alias: 'user',
  })
  user?: User;
}

@table('user_web_push_subscriptions')
export class UserWebPushSubscription {
  @field({ primaryKey: true, generated: true })
  id!: string;

  @field()
  userId!: string;

  @field()
  endpoint!: string;

  @field()
  p256dh!: string;

  @field()
  auth!: string;

  @field()
  deviceType!: PushDeviceType;

  @field()
  userAgent!: string;

  @field({ type: FieldType.TIMESTAMP, generated: true })
  createdAt!: Date;

  @manyToOne({
    entity: () => User,
    localField: 'userId',
    foreignField: 'id',
    alias: 'user',
  })
  user?: User;
}
