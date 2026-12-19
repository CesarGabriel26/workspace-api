-- Canal é uma dimensão de primeira classe: WhatsApp e Web Chat são canais
-- diferentes, mas tickets e mensagens permanecem no mesmo domínio.
CREATE TABLE channels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    key VARCHAR(80) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL,
    type VARCHAR(30) NOT NULL CHECK (type IN ('whatsapp', 'webchat', 'email', 'other')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    settings JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_channels_updated_at
    BEFORE UPDATE ON channels
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Conserva a origem dos atendimentos migrados do SunnyChat legado.
INSERT INTO channels (id, key, name, type)
VALUES ('00000000-0000-4000-8000-000000000001', 'legacy-whatsapp', 'WhatsApp (legado)', 'whatsapp');

ALTER TABLE tickets ADD COLUMN channel_id UUID;

UPDATE tickets
SET channel_id = '00000000-0000-4000-8000-000000000001'
WHERE channel_id IS NULL;

ALTER TABLE tickets
    ALTER COLUMN channel_id SET NOT NULL,
    ADD CONSTRAINT fk_tickets_channel
        FOREIGN KEY (channel_id) REFERENCES channels(id) ON DELETE RESTRICT;

DROP INDEX IF EXISTS uq_tickets_open_per_client;
CREATE UNIQUE INDEX uq_tickets_open_per_client_channel
    ON tickets (client_id, channel_id)
    WHERE status IN ('Aguardando', 'Atendendo');

CREATE INDEX idx_tickets_channel_status_updated
    ON tickets (channel_id, status, updated_at DESC);

ALTER TABLE messages
    ADD COLUMN channel_id UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001',
    ADD CONSTRAINT fk_messages_channel
        FOREIGN KEY (channel_id) REFERENCES channels(id) ON DELETE RESTRICT;

ALTER TABLE messages ALTER COLUMN channel_id DROP DEFAULT;

CREATE INDEX idx_messages_channel_timestamp
    ON messages (channel_id, timestamp DESC);

ALTER TABLE wa_raw_messages
    ADD COLUMN channel_id UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001',
    ADD CONSTRAINT fk_wa_raw_messages_channel
        FOREIGN KEY (channel_id) REFERENCES channels(id) ON DELETE RESTRICT;

ALTER TABLE wa_raw_messages ALTER COLUMN channel_id DROP DEFAULT;

CREATE INDEX idx_wa_raw_messages_channel
    ON wa_raw_messages (channel_id, chat_jid);