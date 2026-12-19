import { getPool } from '@raymondfox/lite-orm';
import {
  AuthenticationCreds,
  AuthenticationState,
  BufferJSON,
  initAuthCreds,
  proto,
  SignalDataTypeMap,
} from 'baileys';

export async function usePostgresAuthState(channelId: string): Promise<{
  state: AuthenticationState;
  saveCreds: () => Promise<void>;
  clearAll: () => Promise<void>;
}> {
  const db = getPool();

  const readData = async <T = unknown>(keyId: string): Promise<T | null> => {
    const { rows } = await db.query<{ data: unknown }>(
      `SELECT data FROM whatsapp_auth_state WHERE channel_id = $1 AND key_id = $2`,
      [channelId, keyId],
    );
    if (!rows.length) return null;
    const raw = typeof rows[0].data === 'string' ? rows[0].data : JSON.stringify(rows[0].data);
    return JSON.parse(raw, BufferJSON.reviver) as T;
  };

  const writeData = async (keyId: string, value: unknown): Promise<void> => {
    const serialized = JSON.stringify(value, BufferJSON.replacer);
    await db.query(
      `INSERT INTO whatsapp_auth_state (channel_id, key_id, data, updated_at)
       VALUES ($1, $2, $3::jsonb, NOW())
       ON CONFLICT (channel_id, key_id)
       DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
      [channelId, keyId, serialized],
    );
  };

  const removeData = async (keyId: string): Promise<void> => {
    await db.query(`DELETE FROM whatsapp_auth_state WHERE channel_id = $1 AND key_id = $2`, [
      channelId,
      keyId,
    ]);
  };

  const creds: AuthenticationCreds = (await readData<AuthenticationCreds>('creds')) || initAuthCreds();

  return {
    state: {
      creds,
      keys: {
        get: async (type, ids) => {
          const result: { [id: string]: SignalDataTypeMap[typeof type] } = {};
          if (!ids.length) return result;

          const keyIds = ids.map((id) => `${type}:${id}`);
          const { rows } = await db.query<{ key_id: string; data: unknown }>(
            `SELECT key_id, data FROM whatsapp_auth_state WHERE channel_id = $1 AND key_id = ANY($2::text[])`,
            [channelId, keyIds],
          );

          const prefix = `${type}:`;
          for (const row of rows) {
            const rawId = row.key_id.slice(prefix.length);
            const raw = typeof row.data === 'string' ? row.data : JSON.stringify(row.data);
            let value = JSON.parse(raw, BufferJSON.reviver);
            if (type === 'app-state-sync-key' && value) {
              value = proto.Message.AppStateSyncKeyData.fromObject(value);
            }
            result[rawId] = value;
          }
          return result;
        },
        set: async (data) => {
          const tasks: Promise<void>[] = [];
          for (const category in data) {
            const categoryData = data[category as keyof typeof data];
            if (!categoryData) continue;
            for (const id in categoryData) {
              const value = categoryData[id];
              const keyId = `${category}:${id}`;
              tasks.push(value ? writeData(keyId, value) : removeData(keyId));
            }
          }
          await Promise.all(tasks);
        },
      },
    },
    saveCreds: async () => {
      await writeData('creds', creds);
    },
    clearAll: async () => {
      await db.query(`DELETE FROM whatsapp_auth_state WHERE channel_id = $1`, [channelId]);
    },
  };
}
