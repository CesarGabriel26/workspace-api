-- =============================================================================
-- 006 - Persistência de Credenciais Baileys Multi-Instância (por channel_id)
-- =============================================================================

CREATE TABLE IF NOT EXISTS whatsapp_auth_state (
    channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    key_id VARCHAR(255) NOT NULL,
    data JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (channel_id, key_id)
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_auth_state_channel
    ON whatsapp_auth_state (channel_id);
