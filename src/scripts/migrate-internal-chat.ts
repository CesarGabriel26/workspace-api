import { Db, MongoClient } from 'mongodb';
import { Pool } from 'pg';
import { getPool } from '@raymondfox/lite-orm';
import { env } from '../config/env';
import { connectDatabase, disconnectDatabase, executeMigrations } from '../infra/database';
import logger from '../logger';

const log = logger.scope('InternalChatETL');

function stripInvalidPgChars(value: string): string {
  return value.replace(/\u0000/g, '').replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '');
}

function normalizeString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = stripInvalidPgChars(String(value)).trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeDate(value: unknown, fallback = new Date()): Date {
  if (!value) return fallback;
  const parsed = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
}

export async function migrateInternalChats(db: Db, pool: Pool): Promise<void> {
    // 1. Mapa de usuários existentes (por username lowercase e legacy_mongo_id)
    const userIdByKey = new Map<string, string>();
    const usersRes = await pool.query<{ id: string; username: string; legacy_mongo_id: string | null }>(
      `SELECT id, username, legacy_mongo_id FROM users`,
    );
    for (const u of usersRes.rows) {
      userIdByKey.set(u.username.trim().toLowerCase(), u.id);
      if (u.legacy_mongo_id) userIdByKey.set(u.legacy_mongo_id, u.id);
    }

    const resolveOrCreateUser = async (ref: unknown): Promise<string | null> => {
      const clean = normalizeString(ref);
      if (!clean) return null;
      const existing = userIdByKey.get(clean) ?? userIdByKey.get(clean.toLowerCase());
      if (existing) return existing;

      // Cria usuário inativo de histórico para ex-colaboradores sem perder remetentes/conversas
      const inserted = await pool.query<{ id: string }>(
        `
        INSERT INTO users (username, password_hash, department, is_active, created_by)
        VALUES ($1, '$2a$10$legacy.inactive.user.placeholder.hash.00000000000000000', 'user', FALSE, 'mongo-etl')
        ON CONFLICT (username) DO UPDATE SET username = EXCLUDED.username
        RETURNING id
        `,
        [clean],
      );
      const id = inserted.rows[0].id;
      userIdByKey.set(clean.toLowerCase(), id);
      return id;
    };

    // 2. Carrega chats internos do MongoDB
    const mongoChats = await db.collection('internalchats').find().toArray();
    log.info(`Migrando ${mongoChats.length} conversas internas...`);

    const MSG_BATCH_SIZE = 250;
    const MSG_COLS = 16;

    let migratedChats = 0;
    let migratedMessages = 0;
    let migratedReads = 0;

    // Guarda pares (legacyMsgId, readByUserId) para popular internal_message_reads ao final
    const pendingReads: Array<{ legacyMsgId: string; userId: string }> = [];
    // Guarda pares (legacyMsgId, replyToLegacyMsgId) para resolver reply_to_message_id em SQL
    const pendingReplies: Array<{ legacyMsgId: string; replyToLegacyId: string }> = [];

    for (const c of mongoChats) {
      const legacyChatId = String(c._id);
      const isGroup = Boolean(c.isGroup);
      const groupKind =
        c.groupKind === 'custom' || c.groupKind === 'sector' ? c.groupKind : isGroup ? 'custom' : null;
      const department = normalizeString(c.department);
      const name = normalizeString(c.name);
      const icon = normalizeString(c.icon);
      const createdById = await resolveOrCreateUser(c.createdBy);
      const updatedAt = normalizeDate(c.updatedAt, new Date());

      let pgChatId: string | null = null;

      // Se for grupo de setor, reutiliza o grupo de setor já existente no PG para não duplicar
      if (isGroup && groupKind === 'sector' && (department || name)) {
        const deptName = department || name!;
        const existingSector = await pool.query<{ id: string }>(
          `
          SELECT id FROM internal_chats
          WHERE is_group = TRUE AND group_kind = 'sector' AND LOWER(department) = LOWER($1)
          LIMIT 1
          `,
          [deptName],
        );
        if (existingSector.rows[0]?.id) {
          pgChatId = existingSector.rows[0].id;
          await pool.query(
            `UPDATE internal_chats SET legacy_mongo_id = COALESCE(legacy_mongo_id, $1), updated_at = GREATEST(updated_at, $2) WHERE id = $3`,
            [legacyChatId, updatedAt, pgChatId],
          );
        }
      }

      if (!pgChatId) {
        const chatRes = await pool.query<{ id: string }>(
          `
          INSERT INTO internal_chats (
            legacy_mongo_id, is_group, name, icon, group_kind, department, created_by_id, updated_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          ON CONFLICT (legacy_mongo_id) DO UPDATE SET
            name = COALESCE(EXCLUDED.name, internal_chats.name),
            icon = COALESCE(EXCLUDED.icon, internal_chats.icon),
            updated_at = GREATEST(internal_chats.updated_at, EXCLUDED.updated_at)
          RETURNING id
          `,
          [legacyChatId, isGroup, name, icon, groupKind, department, createdById, updatedAt],
        );
        pgChatId = chatRes.rows[0].id;
      }

      // Participantes
      const participantIds: string[] = [];
      for (const p of Array.isArray(c.participants) ? c.participants : []) {
        const uid = await resolveOrCreateUser(p);
        if (!uid) continue;
        participantIds.push(uid);
        await pool.query(
          `INSERT INTO internal_chat_participants (chat_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [pgChatId, uid],
        );
      }

      // Mensagens em lotes (batch insert)
      const msgs = Array.isArray(c.messages) ? c.messages : [];
      for (let i = 0; i < msgs.length; i += MSG_BATCH_SIZE) {
        const chunk = msgs.slice(i, i + MSG_BATCH_SIZE);
        const values: unknown[] = [];
        const placeholders: string[] = [];

        for (let idx = 0; idx < chunk.length; idx++) {
          const m = chunk[idx];
          const legacyMsgId = m._id ? String(m._id) : `${legacyChatId}_${i + idx}`;
          const senderId = await resolveOrCreateUser(m.senderId);
          const receiverId = isGroup ? null : await resolveOrCreateUser(m.receiverId);
          const isRead = Boolean(m.read);

          if (m.replyToMessageId) {
            pendingReplies.push({
              legacyMsgId,
              replyToLegacyId: String(m.replyToMessageId),
            });
          }

          // Popula leituras: remetente + readBy[] + (em DM, receiver se read === true)
          if (senderId) {
            pendingReads.push({ legacyMsgId, userId: senderId });
          }
          if (!isGroup && isRead && receiverId) {
            pendingReads.push({ legacyMsgId, userId: receiverId });
          }
          if (Array.isArray(m.readBy)) {
            for (const readerRef of m.readBy) {
              const readerId = await resolveOrCreateUser(readerRef);
              if (readerId) pendingReads.push({ legacyMsgId, userId: readerId });
            }
          }

          const offset = idx * MSG_COLS;
          const rowPlaceholders: string[] = [];
          for (let col = 1; col <= MSG_COLS; col++) {
            rowPlaceholders.push(`$${offset + col}`);
          }
          placeholders.push(`(${rowPlaceholders.join(', ')})`);

          values.push(
            legacyMsgId,
            pgChatId,
            senderId,
            receiverId,
            m.message !== null && m.message !== undefined ? stripInvalidPgChars(String(m.message)) : '',
            normalizeString(m.type) || 'text',
            normalizeString(m.direction),
            normalizeDate(m.timestamp, updatedAt),
            isRead,
            Boolean(m.edited),
            Boolean(m.deleted),
            null, // media_storage_key (mídias legadas usam file_link)
            normalizeString(m.fileLink),
            normalizeString(m.fileName),
            Number.isFinite(Number(m.width)) ? Number(m.width) : null,
            Number.isFinite(Number(m.height)) ? Number(m.height) : null,
          );
        }

        await pool.query(
          `
          INSERT INTO internal_messages (
            legacy_mongo_id, chat_id, sender_id, receiver_id,
            body, type, direction, timestamp,
            read, edited, deleted,
            media_storage_key, file_link, file_name, width, height
          ) VALUES ${placeholders.join(', ')}
          ON CONFLICT (legacy_mongo_id) DO NOTHING
          `,
          values,
        );

        migratedMessages += chunk.length;
      }

      migratedChats++;
    }

    // 3. Resolver replies em lote via SQL
    let resolvedReplies = 0;
    if (pendingReplies.length > 0) {
      const legacyIds = pendingReplies.map((r) => r.legacyMsgId);
      const targetIds = pendingReplies.map((r) => r.replyToLegacyId);
      const replyRes = await pool.query(
        `
        UPDATE internal_messages m
        SET reply_to_message_id = target.id
        FROM unnest($1::text[], $2::text[]) AS pair(src_legacy, dst_legacy)
        JOIN internal_messages target ON target.legacy_mongo_id = pair.dst_legacy
        WHERE m.legacy_mongo_id = pair.src_legacy
          AND m.reply_to_message_id IS NULL
        `,
        [legacyIds, targetIds],
      );
      resolvedReplies = replyRes.rowCount ?? 0;
    }

    // 4. Inserir internal_message_reads em lotes (para unreadCount ficar 100% fiel)
    const READ_BATCH_SIZE = 2000;
    for (let i = 0; i < pendingReads.length; i += READ_BATCH_SIZE) {
      const slice = pendingReads.slice(i, i + READ_BATCH_SIZE);
      const msgLegacyIds = slice.map((r) => r.legacyMsgId);
      const userIds = slice.map((r) => r.userId);
      const rRes = await pool.query(
        `
        INSERT INTO internal_message_reads (message_id, user_id)
        SELECT m.id, pair.uid
        FROM unnest($1::text[], $2::uuid[]) AS pair(legacy_id, uid)
        JOIN internal_messages m ON m.legacy_mongo_id = pair.legacy_id
        ON CONFLICT DO NOTHING
        `,
        [msgLegacyIds, userIds],
      );
      migratedReads += rRes.rowCount ?? 0;
    }

    // 5. Atualiza updated_at de cada chat com a última mensagem real
    await pool.query(`
      UPDATE internal_chats c
      SET updated_at = sub.max_ts
      FROM (
        SELECT chat_id, MAX(timestamp) AS max_ts
        FROM internal_messages
        GROUP BY chat_id
      ) sub
      WHERE c.id = sub.chat_id
    `);

    log.success(
      `Chat Interno migrado com sucesso! Conversas: ${migratedChats} | Mensagens: ${migratedMessages} | Replies resolvidos: ${resolvedReplies} | Leituras registradas: ${migratedReads}`,
    );
}

async function main() {
  if (!env.mongo.uri) {
    log.fatal('MONGO_URI não configurada no .env.');
    process.exit(1);
  }

  await connectDatabase();
  await executeMigrations();

  const pool = getPool();
  const mongoClient = new MongoClient(env.mongo.uri);
  await mongoClient.connect();
  const db = mongoClient.db();
  log.success(`Conectado ao MongoDB legado: ${db.databaseName}`);

  try {
    await migrateInternalChats(db, pool);
  } finally {
    await mongoClient.close();
    await disconnectDatabase();
  }
}

if (require.main === module) {
  main().catch((error) => {
    log.fatal(`Falha na migração do Chat Interno: ${error?.message || String(error)}`, {
      stack: error?.stack,
    });
    process.exit(1);
  });
}
