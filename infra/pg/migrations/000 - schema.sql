-- @up
-- =============================================================================
-- Sunny Workspace API - Schema Inicial (PostgreSQL 17)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "unaccent";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- Trigger utilitário para atualizar updated_at automaticamente
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =============================================================================
-- 1. DEPARTAMENTOS E USUÁRIOS (EQUIPE INTERNA)
-- =============================================================================

CREATE TABLE departments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug VARCHAR(60) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL UNIQUE,
    is_serviceable BOOLEAN NOT NULL DEFAULT TRUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_departments_updated_at
    BEFORE UPDATE ON departments
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

INSERT INTO departments (slug, name, is_serviceable) VALUES
    ('suporte', 'Suporte', TRUE),
    ('financeiro', 'Financeiro', TRUE),
    ('comercial', 'Comercial', TRUE),
    ('desenvolvedor', 'Desenvolvedor', TRUE),
    ('user', 'user', FALSE)
ON CONFLICT (slug) DO NOTHING;

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    legacy_mongo_id VARCHAR(64) UNIQUE,
    username VARCHAR(120) NOT NULL UNIQUE,
    email VARCHAR(255) UNIQUE,
    password_hash TEXT NOT NULL,
    department_id UUID REFERENCES departments(id) ON DELETE SET NULL,
    department VARCHAR(60) NOT NULL DEFAULT 'user',
    role VARCHAR(40) NOT NULL DEFAULT 'agent',
    signature_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    whatsapp_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    phone_number VARCHAR(40) NOT NULL DEFAULT '',
    notify_on_duty BOOLEAN NOT NULL DEFAULT FALSE,
    notify_on_business_hours BOOLEAN NOT NULL DEFAULT FALSE,
    web_push_notify_on_duty BOOLEAN NOT NULL DEFAULT TRUE,
    web_push_notify_on_business_hours BOOLEAN NOT NULL DEFAULT TRUE,
    notify_client_messages BOOLEAN NOT NULL DEFAULT FALSE,
    is_online BOOLEAN NOT NULL DEFAULT FALSE,
    user_status VARCHAR(20) NOT NULL DEFAULT 'offline'
        CHECK (user_status IN ('online', 'away', 'offline')),
    last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    is_reset BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_email_allowed BOOLEAN NOT NULL DEFAULT TRUE,
    created_by VARCHAR(120) NOT NULL DEFAULT 'system',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_users_department ON users (department);
CREATE INDEX idx_users_active ON users (is_active) WHERE is_active = TRUE;

CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE user_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token TEXT NOT NULL UNIQUE,
    device_info VARCHAR(255) NOT NULL DEFAULT '',
    ip_address VARCHAR(80) NOT NULL DEFAULT '',
    user_agent TEXT NOT NULL DEFAULT '',
    session_name VARCHAR(120) NOT NULL DEFAULT '',
    login_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_activity TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    revoked_at TIMESTAMPTZ
);

CREATE INDEX idx_user_sessions_user_id ON user_sessions (user_id);
CREATE INDEX idx_user_sessions_active ON user_sessions (user_id, revoked_at) WHERE revoked_at IS NULL;

CREATE TABLE user_push_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token TEXT NOT NULL,
    platform VARCHAR(30) NOT NULL DEFAULT 'mobile',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, token)
);

CREATE INDEX idx_user_push_tokens_user_id ON user_push_tokens (user_id);

CREATE TABLE user_web_push_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    device_type VARCHAR(20) NOT NULL DEFAULT 'desktop'
        CHECK (device_type IN ('mobile', 'desktop')),
    user_agent TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, endpoint)
);

CREATE INDEX idx_user_web_push_user_id ON user_web_push_subscriptions (user_id);

-- =============================================================================
-- 2. EMPRESAS E CLIENTES (RELAÇÃO N:N VIA client_companies)
-- =============================================================================

CREATE TABLE companies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    legacy_mongo_id VARCHAR(64) UNIQUE,
    code VARCHAR(64) UNIQUE,
    name VARCHAR(255) NOT NULL,
    trade_name VARCHAR(255),
    cnpj VARCHAR(20),
    address TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_companies_name_trgm ON companies USING GIN (name gin_trgm_ops);
CREATE INDEX idx_companies_code ON companies (code);

CREATE TRIGGER trg_companies_updated_at
    BEFORE UPDATE ON companies
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE clients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    legacy_mongo_id VARCHAR(64) UNIQUE,
    phone VARCHAR(64) NOT NULL UNIQUE,
    lid VARCHAR(80) UNIQUE,
    name VARCHAR(255) NOT NULL DEFAULT '',
    pushname VARCHAR(255) NOT NULL DEFAULT '',
    profile_pic_url TEXT NOT NULL DEFAULT '',
    avatar_storage_key TEXT,
    name_manually_updated BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_clients_name_trgm ON clients USING GIN (name gin_trgm_ops);
CREATE INDEX idx_clients_lid ON clients (lid) WHERE lid IS NOT NULL;

CREATE TRIGGER trg_clients_updated_at
    BEFORE UPDATE ON clients
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Tabela pivô N:N: permite que um número (client) pertença a múltiplas empresas
CREATE TABLE client_companies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    role_label VARCHAR(120),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (client_id, company_id)
);

CREATE INDEX idx_client_companies_client_id ON client_companies (client_id);
CREATE INDEX idx_client_companies_company_id ON client_companies (company_id);

-- =============================================================================
-- 3. ETIQUETAS (LABELS) E TICKETS DE ATENDIMENTO
-- =============================================================================

CREATE TABLE labels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    legacy_mongo_id VARCHAR(64) UNIQUE,
    name VARCHAR(100) NOT NULL UNIQUE,
    color VARCHAR(20) NOT NULL DEFAULT '#3B82F6',
    created_by VARCHAR(120) NOT NULL DEFAULT 'system',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_labels_updated_at
    BEFORE UPDATE ON labels
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    legacy_mongo_id VARCHAR(64) UNIQUE,
    code BIGSERIAL NOT NULL UNIQUE,
    client_id UUID NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
    company_id UUID REFERENCES companies(id) ON DELETE SET NULL,
    phone_number VARCHAR(64) NOT NULL,
    department_id UUID REFERENCES departments(id) ON DELETE SET NULL,
    department VARCHAR(60) NOT NULL,
    status VARCHAR(40) NOT NULL DEFAULT 'Aguardando',
    unread_count INTEGER NOT NULL DEFAULT 0,
    accepted_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
    accepted_by_name VARCHAR(120),
    closed_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
    closed_by_name VARCHAR(120),
    opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    closed_at TIMESTAMPTZ,
    close_reason VARCHAR(255),
    close_activity VARCHAR(255),
    resolution_status VARCHAR(30)
        CHECK (resolution_status IS NULL OR resolution_status IN ('resolvido', 'nao_resolvido', 'em_andamento')),
    obs TEXT,
    is_hibernated BOOLEAN NOT NULL DEFAULT FALSE,
    notified_levels SMALLINT[] NOT NULL DEFAULT '{}',
    invalid_option_count INTEGER NOT NULL DEFAULT 0,
    away_notified_at TIMESTAMPTZ,
    unassigned_department_notified_at TIMESTAMPTZ,
    waiting_department_notified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Garante no máximo 1 ticket ativo (Aguardando / Atendendo) por contato
CREATE UNIQUE INDEX uq_tickets_open_per_client
    ON tickets (client_id)
    WHERE status IN ('Aguardando', 'Atendendo');

CREATE INDEX idx_tickets_status_updated ON tickets (status, updated_at DESC);
CREATE INDEX idx_tickets_client_updated ON tickets (client_id, updated_at DESC);
CREATE INDEX idx_tickets_company_updated ON tickets (company_id, updated_at DESC) WHERE company_id IS NOT NULL;
CREATE INDEX idx_tickets_phone_status ON tickets (phone_number, status);
CREATE INDEX idx_tickets_department_status ON tickets (department, status);
CREATE INDEX idx_tickets_opened_at_dept ON tickets (opened_at DESC, department);
CREATE INDEX idx_tickets_status_closed_at ON tickets (status, closed_at DESC);

CREATE TRIGGER trg_tickets_updated_at
    BEFORE UPDATE ON tickets
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE ticket_labels (
    ticket_id UUID NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    label_id UUID NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (ticket_id, label_id)
);

CREATE INDEX idx_ticket_labels_label_id ON ticket_labels (label_id);

-- =============================================================================
-- 4. MENSAGENS DESACOPLADAS (SUPORTE A REPLY E FORWARD ENTRE TICKETS)
-- =============================================================================

CREATE TABLE messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    legacy_mongo_id VARCHAR(64) UNIQUE,
    ticket_id UUID REFERENCES tickets(id) ON DELETE SET NULL,
    client_id UUID NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
    sender_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    wa_message_id VARCHAR(160) UNIQUE,
    temp_message_id VARCHAR(160),
    body TEXT NOT NULL DEFAULT '',
    type VARCHAR(40) NOT NULL DEFAULT 'text',
    direction VARCHAR(20) NOT NULL,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status VARCHAR(40),
    delivered BOOLEAN NOT NULL DEFAULT FALSE,
    read BOOLEAN NOT NULL DEFAULT FALSE,

    -- Auto-relacionamentos cross-ticket (reply e forward de qualquer ticket!)
    reply_to_message_id UUID REFERENCES messages(id) ON DELETE SET NULL,
    reply_to_wa_message_id VARCHAR(160),
    forwarded_from_message_id UUID REFERENCES messages(id) ON DELETE SET NULL,
    is_forwarded BOOLEAN NOT NULL DEFAULT FALSE,

    -- Edição e deleção
    edited BOOLEAN NOT NULL DEFAULT FALSE,
    edited_at TIMESTAMPTZ,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMPTZ,

    -- Mídia / Object Storage (RustFS / S3)
    has_media BOOLEAN NOT NULL DEFAULT FALSE,
    media_storage_key TEXT,
    file_link TEXT,
    file_name VARCHAR(512),
    mime_type VARCHAR(120),
    file_size BIGINT,
    width INTEGER,
    height INTEGER,

    -- Notas internas e metadados de transferência
    notes TEXT,
    transferred_from VARCHAR(120),
    transferred_to VARCHAR(120),
    target_user VARCHAR(120),

    -- Payloads ricos do WhatsApp
    vcard JSONB,
    external_ad_reply JSONB,
    interactive_data JSONB,
    bot_message_key VARCHAR(64),

    -- Enriquecimentos de IA
    transcription TEXT,
    transcription_loading BOOLEAN NOT NULL DEFAULT FALSE,
    image_analysis TEXT,
    image_analysis_loading BOOLEAN NOT NULL DEFAULT FALSE,
    pdf_text TEXT,
    pdf_text_loading BOOLEAN NOT NULL DEFAULT FALSE,
    pdf_summary TEXT,
    pdf_summary_loading BOOLEAN NOT NULL DEFAULT FALSE,

    -- Full-Text Search em português (compatível com $tsquery do lite-orm)
    search_vector TSVECTOR GENERATED ALWAYS AS (
        to_tsvector(
            'portuguese',
            coalesce(body, '') || ' ' ||
            coalesce(file_name, '') || ' ' ||
            coalesce(transcription, '') || ' ' ||
            coalesce(pdf_summary, '')
        )
    ) STORED,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_messages_ticket_ts ON messages (ticket_id, timestamp ASC);
CREATE INDEX idx_messages_client_ts ON messages (client_id, timestamp DESC);
CREATE INDEX idx_messages_reply_to ON messages (reply_to_message_id) WHERE reply_to_message_id IS NOT NULL;
CREATE INDEX idx_messages_forwarded_from ON messages (forwarded_from_message_id) WHERE forwarded_from_message_id IS NOT NULL;
CREATE INDEX idx_messages_temp_id ON messages (temp_message_id) WHERE temp_message_id IS NOT NULL;
CREATE INDEX idx_messages_search_vector ON messages USING GIN (search_vector);

CREATE TRIGGER trg_messages_updated_at
    BEFORE UPDATE ON messages
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE wa_raw_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    wa_message_id VARCHAR(160) NOT NULL UNIQUE,
    chat_jid VARCHAR(120) NOT NULL,
    from_me BOOLEAN NOT NULL DEFAULT FALSE,
    has_media BOOLEAN NOT NULL DEFAULT FALSE,
    media_type VARCHAR(60),
    raw_payload JSONB NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '180 days'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_wa_raw_messages_chat_jid ON wa_raw_messages (chat_jid);
CREATE INDEX idx_wa_raw_messages_expires_at ON wa_raw_messages (expires_at);

-- =============================================================================
-- 5. CHAT INTERNO (EQUIPE)
-- =============================================================================

CREATE TABLE internal_chats (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    legacy_mongo_id VARCHAR(64) UNIQUE,
    is_group BOOLEAN NOT NULL DEFAULT FALSE,
    name VARCHAR(160),
    icon TEXT,
    group_kind VARCHAR(20)
        CHECK (group_kind IS NULL OR group_kind IN ('custom', 'sector')),
    department VARCHAR(60),
    created_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_internal_chats_updated_at
    BEFORE UPDATE ON internal_chats
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE internal_chat_participants (
    chat_id UUID NOT NULL REFERENCES internal_chats(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (chat_id, user_id)
);

CREATE INDEX idx_internal_chat_participants_user_id ON internal_chat_participants (user_id);

CREATE TABLE internal_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    legacy_mongo_id VARCHAR(64) UNIQUE,
    chat_id UUID NOT NULL REFERENCES internal_chats(id) ON DELETE CASCADE,
    sender_id UUID REFERENCES users(id) ON DELETE SET NULL,
    receiver_id UUID REFERENCES users(id) ON DELETE SET NULL,
    body TEXT NOT NULL DEFAULT '',
    type VARCHAR(40) NOT NULL DEFAULT 'text',
    direction VARCHAR(20),
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    read BOOLEAN NOT NULL DEFAULT FALSE,
    edited BOOLEAN NOT NULL DEFAULT FALSE,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    reply_to_message_id UUID REFERENCES internal_messages(id) ON DELETE SET NULL,
    media_storage_key TEXT,
    file_link TEXT,
    file_name VARCHAR(512),
    width INTEGER,
    height INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_internal_messages_chat_ts ON internal_messages (chat_id, timestamp ASC);
CREATE INDEX idx_internal_messages_unread ON internal_messages (receiver_id, read) WHERE read = FALSE;

CREATE TABLE internal_message_reads (
    message_id UUID NOT NULL REFERENCES internal_messages(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (message_id, user_id)
);

-- =============================================================================
-- 6. TAREFAS E NOTIFICAÇÕES DE TAREFAS
-- =============================================================================

CREATE TABLE tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    legacy_mongo_id VARCHAR(64) UNIQUE,
    task_code VARCHAR(64) NOT NULL UNIQUE,
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    company_id UUID REFERENCES companies(id) ON DELETE SET NULL,
    company_name VARCHAR(255),
    is_internal BOOLEAN NOT NULL DEFAULT FALSE,
    created_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
    created_by_name VARCHAR(120) NOT NULL,
    assigned_to_id UUID REFERENCES users(id) ON DELETE SET NULL,
    assigned_to_name VARCHAR(120) NOT NULL,
    scheduled_date DATE,
    scheduled_time VARCHAR(20),
    completion_description TEXT,
    completed_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
    completed_by_name VARCHAR(120),
    completed_at TIMESTAMPTZ,
    status VARCHAR(30) NOT NULL DEFAULT 'Agendado'
        CHECK (status IN ('Agendado', 'Hoje', 'Vencido', 'Cancelado', 'Concluído')),
    ticket_id UUID REFERENCES tickets(id) ON DELETE SET NULL,
    client_id UUID REFERENCES clients(id) ON DELETE SET NULL,
    phone_number VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_tasks_status_created ON tasks (status, created_at DESC);
CREATE INDEX idx_tasks_assigned_status ON tasks (assigned_to_id, status);
CREATE INDEX idx_tasks_company_status ON tasks (company_id, status) WHERE company_id IS NOT NULL;
CREATE INDEX idx_tasks_ticket_id ON tasks (ticket_id) WHERE ticket_id IS NOT NULL;
CREATE INDEX idx_tasks_internal_status ON tasks (is_internal, status);

CREATE TRIGGER trg_tasks_updated_at
    BEFORE UPDATE ON tasks
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE task_comments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    legacy_mongo_id VARCHAR(64) UNIQUE,
    task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    comment TEXT NOT NULL,
    created_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
    created_by_name VARCHAR(120) NOT NULL,
    type VARCHAR(20) NOT NULL DEFAULT 'comment'
        CHECK (type IN ('comment', 'system')),
    mentions TEXT[] NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_task_comments_task_id ON task_comments (task_id, created_at ASC);

CREATE TABLE task_attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    legacy_mongo_id VARCHAR(64) UNIQUE,
    task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    storage_key TEXT,
    file_link TEXT NOT NULL,
    file_name VARCHAR(512) NOT NULL,
    file_type VARCHAR(60) NOT NULL DEFAULT 'image',
    uploaded_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
    uploaded_by_name VARCHAR(120) NOT NULL,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_task_attachments_task_id ON task_attachments (task_id);

CREATE TABLE task_transfers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    from_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    from_user_name VARCHAR(120) NOT NULL,
    to_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    to_user_name VARCHAR(120) NOT NULL,
    comment TEXT,
    transferred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_task_transfers_task_id ON task_transfers (task_id, transferred_at ASC);

CREATE TABLE task_acknowledgments (
    task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    acknowledged_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (task_id, user_id)
);

CREATE TABLE task_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    legacy_mongo_id VARCHAR(64) UNIQUE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    task_id UUID REFERENCES tasks(id) ON DELETE CASCADE,
    type VARCHAR(40) NOT NULL
        CHECK (type IN ('assigned', 'mentioned', 'comment', 'status_change', 'transfer', 'edited', 'scheduled', 'acknowledged')),
    role VARCHAR(40) NOT NULL DEFAULT 'assignee'
        CHECK (role IN ('assignee', 'author', 'mentioned', 'previous_assignee')),
    message TEXT NOT NULL,
    read BOOLEAN NOT NULL DEFAULT FALSE,
    task_title VARCHAR(255),
    triggered_by VARCHAR(120),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_task_notifications_user_unread ON task_notifications (user_id, read, created_at DESC);

-- =============================================================================
-- 7. CONFIGURAÇÕES, RESPOSTAS RÁPIDAS, EXPEDIENTE, BOT E CHAT IA
-- =============================================================================

CREATE TABLE quick_replies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    legacy_mongo_id VARCHAR(64) UNIQUE,
    shortcut VARCHAR(80) NOT NULL UNIQUE,
    title VARCHAR(160) NOT NULL,
    message TEXT NOT NULL,
    created_by VARCHAR(120) NOT NULL,
    updated_by VARCHAR(120),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_quick_replies_updated_at
    BEFORE UPDATE ON quick_replies
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE close_reasons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    legacy_mongo_id VARCHAR(64) UNIQUE,
    reason VARCHAR(255) NOT NULL UNIQUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_close_reasons_updated_at
    BEFORE UPDATE ON close_reasons
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE close_reason_activities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    close_reason_id UUID NOT NULL REFERENCES close_reasons(id) ON DELETE CASCADE,
    activity VARCHAR(255) NOT NULL,
    UNIQUE (close_reason_id, activity)
);

CREATE TABLE business_hours (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    legacy_mongo_id VARCHAR(64) UNIQUE,
    timezone VARCHAR(80) NOT NULL DEFAULT 'America/Sao_Paulo',
    days JSONB NOT NULL DEFAULT '[]'::jsonb,
    holidays TEXT[] NOT NULL DEFAULT '{}',
    updated_by VARCHAR(120) NOT NULL DEFAULT 'system',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_business_hours_updated_at
    BEFORE UPDATE ON business_hours
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE bot_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    legacy_mongo_id VARCHAR(64) UNIQUE,
    key VARCHAR(64) NOT NULL UNIQUE,
    content TEXT NOT NULL,
    is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    updated_by VARCHAR(120) NOT NULL DEFAULT 'system',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_bot_messages_updated_at
    BEFORE UPDATE ON bot_messages
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE bot_menu_options (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    legacy_mongo_id VARCHAR(64) UNIQUE,
    option_key VARCHAR(40) NOT NULL UNIQUE,
    label VARCHAR(160) NOT NULL,
    department VARCHAR(60) NOT NULL,
    reply_content TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    updated_by VARCHAR(120) NOT NULL DEFAULT 'system',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_bot_menu_options_enabled_order ON bot_menu_options (is_enabled, sort_order ASC);

CREATE TRIGGER trg_bot_menu_options_updated_at
    BEFORE UPDATE ON bot_menu_options
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE ai_chats (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    legacy_mongo_id VARCHAR(64) UNIQUE,
    user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    last_updated TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE ai_chat_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ai_chat_id UUID NOT NULL REFERENCES ai_chats(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ai_chat_messages_chat_ts ON ai_chat_messages (ai_chat_id, timestamp ASC);

-- @down
DROP TABLE IF EXISTS ai_chat_messages CASCADE;
DROP TABLE IF EXISTS ai_chats CASCADE;
DROP TABLE IF EXISTS bot_menu_options CASCADE;
DROP TABLE IF EXISTS bot_messages CASCADE;
DROP TABLE IF EXISTS business_hours CASCADE;
DROP TABLE IF EXISTS close_reason_activities CASCADE;
DROP TABLE IF EXISTS close_reasons CASCADE;
DROP TABLE IF EXISTS quick_replies CASCADE;
DROP TABLE IF EXISTS task_notifications CASCADE;
DROP TABLE IF EXISTS task_acknowledgments CASCADE;
DROP TABLE IF EXISTS task_transfers CASCADE;
DROP TABLE IF EXISTS task_attachments CASCADE;
DROP TABLE IF EXISTS task_comments CASCADE;
DROP TABLE IF EXISTS tasks CASCADE;
DROP TABLE IF EXISTS internal_message_reads CASCADE;
DROP TABLE IF EXISTS internal_messages CASCADE;
DROP TABLE IF EXISTS internal_chat_participants CASCADE;
DROP TABLE IF EXISTS internal_chats CASCADE;
DROP TABLE IF EXISTS wa_raw_messages CASCADE;
DROP TABLE IF EXISTS messages CASCADE;
DROP TABLE IF EXISTS ticket_labels CASCADE;
DROP TABLE IF EXISTS tickets CASCADE;
DROP TABLE IF EXISTS labels CASCADE;
DROP TABLE IF EXISTS client_companies CASCADE;
DROP TABLE IF EXISTS clients CASCADE;
DROP TABLE IF EXISTS companies CASCADE;
DROP TABLE IF EXISTS user_web_push_subscriptions CASCADE;
DROP TABLE IF EXISTS user_push_tokens CASCADE;
DROP TABLE IF EXISTS user_sessions CASCADE;
DROP TABLE IF EXISTS users CASCADE;
DROP TABLE IF EXISTS departments CASCADE;
DROP FUNCTION IF EXISTS set_updated_at();
