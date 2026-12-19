-- =============================================================================
-- 004 - Identidades multicanal de clientes e generalização de tickets/mensagens
-- =============================================================================

-- 1. Identidades por canal: permite vincular telefone/LID (WhatsApp),
--    visitor_id / erp_user / email (Webchat) ao mesmo Client unificado.
CREATE TABLE IF NOT EXISTS client_identities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE RESTRICT,
    identity_type VARCHAR(30) NOT NULL
        CHECK (identity_type IN ('whatsapp_phone', 'whatsapp_lid', 'webchat_visitor', 'erp_user', 'email', 'other')),
    external_id VARCHAR(180) NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (channel_id, identity_type, external_id)
);

CREATE INDEX IF NOT EXISTS idx_client_identities_client_id
    ON client_identities (client_id);

CREATE INDEX IF NOT EXISTS idx_client_identities_channel_external
    ON client_identities (channel_id, external_id);

DROP TRIGGER IF EXISTS trg_client_identities_updated_at ON client_identities;
CREATE TRIGGER trg_client_identities_updated_at
    BEFORE UPDATE ON client_identities
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Backfill das identidades existentes do WhatsApp legado
INSERT INTO client_identities (client_id, channel_id, identity_type, external_id)
SELECT c.id, '00000000-0000-4000-8000-000000000001'::uuid, 'whatsapp_phone', c.phone
FROM clients c
WHERE c.phone IS NOT NULL AND c.phone <> ''
  AND EXISTS (SELECT 1 FROM channels WHERE id = '00000000-0000-4000-8000-000000000001'::uuid)
ON CONFLICT (channel_id, identity_type, external_id) DO NOTHING;

INSERT INTO client_identities (client_id, channel_id, identity_type, external_id)
SELECT c.id, '00000000-0000-4000-8000-000000000001'::uuid, 'whatsapp_lid', c.lid
FROM clients c
WHERE c.lid IS NOT NULL AND c.lid <> ''
  AND EXISTS (SELECT 1 FROM channels WHERE id = '00000000-0000-4000-8000-000000000001'::uuid)
ON CONFLICT (channel_id, identity_type, external_id) DO NOTHING;

-- 2. Clientes: telefone deixa de ser obrigatório (clientes do Mini-Chat Web podem ter apenas email/erp_user)
ALTER TABLE clients
    ALTER COLUMN phone DROP NOT NULL,
    ADD COLUMN IF NOT EXISTS email VARCHAR(180);

CREATE UNIQUE INDEX IF NOT EXISTS uq_clients_email_lower
    ON clients (LOWER(email))
    WHERE email IS NOT NULL AND email <> '';

-- 3. Tickets: phone_number nullable + identificador genérico + contexto de origem (sistema, versão, tela)
ALTER TABLE tickets
    ALTER COLUMN phone_number DROP NOT NULL,
    ADD COLUMN IF NOT EXISTS contact_identifier VARCHAR(180),
    ADD COLUMN IF NOT EXISTS origin_metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

UPDATE tickets
SET contact_identifier = phone_number
WHERE contact_identifier IS NULL AND phone_number IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_tickets_contact_identifier
    ON tickets (contact_identifier)
    WHERE contact_identifier IS NOT NULL;

-- 4. Mensagens: generalização de provider_message_id + suporte a notas internas (visibility) + metadata
ALTER TABLE messages
    ADD COLUMN IF NOT EXISTS provider_message_id VARCHAR(160),
    ADD COLUMN IF NOT EXISTS reply_to_provider_message_id VARCHAR(160),
    ADD COLUMN IF NOT EXISTS visibility VARCHAR(20) NOT NULL DEFAULT 'public'
        CHECK (visibility IN ('public', 'internal')),
    ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

UPDATE messages
SET provider_message_id = wa_message_id
WHERE provider_message_id IS NULL AND wa_message_id IS NOT NULL;

UPDATE messages
SET reply_to_provider_message_id = reply_to_wa_message_id
WHERE reply_to_provider_message_id IS NULL AND reply_to_wa_message_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_messages_channel_provider_id
    ON messages (channel_id, provider_message_id)
    WHERE provider_message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_messages_ticket_visibility_ts
    ON messages (ticket_id, visibility, timestamp ASC);
