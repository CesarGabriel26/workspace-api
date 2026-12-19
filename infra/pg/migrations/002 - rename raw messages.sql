-- Generaliza a tabela antes específica do WhatsApp para permitir outros canais.
DO $$
BEGIN
    IF to_regclass('public.raw_messages') IS NULL
       AND to_regclass('public.wa_raw_messages') IS NOT NULL THEN
        ALTER TABLE wa_raw_messages RENAME TO raw_messages;
        ALTER INDEX IF EXISTS idx_wa_raw_messages_chat_jid RENAME TO idx_raw_messages_chat_jid;
        ALTER INDEX IF EXISTS idx_wa_raw_messages_expires_at RENAME TO idx_raw_messages_expires_at;
        ALTER INDEX IF EXISTS idx_wa_raw_messages_channel RENAME TO idx_raw_messages_channel;
        ALTER TABLE raw_messages RENAME COLUMN wa_message_id TO provider_message_id;
        ALTER TABLE raw_messages RENAME COLUMN chat_jid TO conversation_key;
        ALTER TABLE raw_messages RENAME COLUMN from_me TO is_outbound;
        ALTER TABLE raw_messages RENAME COLUMN media_type TO content_type;
        ALTER TABLE raw_messages RENAME CONSTRAINT fk_wa_raw_messages_channel TO fk_raw_messages_channel;
        ALTER TABLE raw_messages DROP CONSTRAINT IF EXISTS wa_raw_messages_wa_message_id_key;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_raw_messages_channel
    ON raw_messages (channel_id, conversation_key);

CREATE UNIQUE INDEX IF NOT EXISTS uq_raw_messages_channel_provider_id
    ON raw_messages (channel_id, provider_message_id);