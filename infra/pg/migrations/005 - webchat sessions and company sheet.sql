-- =============================================================================
-- 005 - Ficha Técnica de Empresas, Sessões de Webchat e Bot por Canal
-- =============================================================================

-- 1. Ficha Técnica (HTML/Markdown) e metadados de sistemas na própria base de empresas
ALTER TABLE companies
    ADD COLUMN IF NOT EXISTS technical_sheet TEXT,
    ADD COLUMN IF NOT EXISTS technical_sheet_updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS technical_sheet_updated_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS external_system_data JSONB NOT NULL DEFAULT '{}'::jsonb;

-- 2. Sessões do Mini-Chat Web embarcável (SSO/HMAC ou pré-chat)
CREATE TABLE IF NOT EXISTS webchat_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    company_id UUID REFERENCES companies(id) ON DELETE SET NULL,
    visitor_key VARCHAR(120) NOT NULL,
    token_hash VARCHAR(128) NOT NULL UNIQUE,
    system_slug VARCHAR(80),
    origin_url TEXT,
    user_agent TEXT NOT NULL DEFAULT '',
    ip_address VARCHAR(64) NOT NULL DEFAULT '',
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_webchat_sessions_channel_client
    ON webchat_sessions (channel_id, client_id);

CREATE INDEX IF NOT EXISTS idx_webchat_sessions_active
    ON webchat_sessions (expires_at)
    WHERE revoked_at IS NULL;

DROP TRIGGER IF EXISTS trg_webchat_sessions_updated_at ON webchat_sessions;
CREATE TRIGGER trg_webchat_sessions_updated_at
    BEFORE UPDATE ON webchat_sessions
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3. Bot messages e menu options com override opcional por canal
ALTER TABLE bot_messages
    ADD COLUMN IF NOT EXISTS channel_id UUID REFERENCES channels(id) ON DELETE CASCADE;

ALTER TABLE bot_messages DROP CONSTRAINT IF EXISTS bot_messages_key_key;

CREATE UNIQUE INDEX IF NOT EXISTS uq_bot_messages_global_key
    ON bot_messages (key)
    WHERE channel_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_bot_messages_channel_key
    ON bot_messages (channel_id, key)
    WHERE channel_id IS NOT NULL;

ALTER TABLE bot_menu_options
    ADD COLUMN IF NOT EXISTS channel_id UUID REFERENCES channels(id) ON DELETE CASCADE;

ALTER TABLE bot_menu_options DROP CONSTRAINT IF EXISTS bot_menu_options_option_key_key;

CREATE UNIQUE INDEX IF NOT EXISTS uq_bot_menu_options_global_key
    ON bot_menu_options (option_key)
    WHERE channel_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_bot_menu_options_channel_key
    ON bot_menu_options (channel_id, option_key)
    WHERE channel_id IS NOT NULL;
