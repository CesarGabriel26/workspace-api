-- 012 - Separação de Mensagens Diretas (1:1) e Mini-Servidores / Grupos com Canais #
-- Preserva 100% das conversas diretas (internal_chats / internal_messages) e migra os grupos legados.

CREATE TABLE IF NOT EXISTS internal_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  slug VARCHAR(120) NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  icon VARCHAR(80) NOT NULL DEFAULT 'forum',
  color VARCHAR(32) NOT NULL DEFAULT '#3b82f6',
  department_id UUID REFERENCES departments(id) ON DELETE SET NULL,
  visibility VARCHAR(16) NOT NULL DEFAULT 'public',
  position INT NOT NULL DEFAULT 0,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_internal_groups_visibility CHECK (visibility IN ('public', 'private'))
);

CREATE TABLE IF NOT EXISTS internal_group_channels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES internal_groups(id) ON DELETE CASCADE,
  name VARCHAR(80) NOT NULL,
  slug VARCHAR(80) NOT NULL,
  topic TEXT NOT NULL DEFAULT '',
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  position INT NOT NULL DEFAULT 0,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_internal_group_channel_slug UNIQUE (group_id, slug)
);

CREATE TABLE IF NOT EXISTS internal_group_members (
  group_id UUID NOT NULL REFERENCES internal_groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(16) NOT NULL DEFAULT 'member',
  muted BOOLEAN NOT NULL DEFAULT FALSE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (group_id, user_id),
  CONSTRAINT chk_internal_group_members_role CHECK (role IN ('owner', 'member'))
);

CREATE TABLE IF NOT EXISTS internal_group_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES internal_groups(id) ON DELETE CASCADE,
  channel_id UUID NOT NULL REFERENCES internal_group_channels(id) ON DELETE CASCADE,
  sender_id UUID REFERENCES users(id) ON DELETE SET NULL,
  sender_name VARCHAR(160) NOT NULL DEFAULT '',
  sender_department VARCHAR(120) NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  type VARCHAR(40) NOT NULL DEFAULT 'text',
  reply_to_message_id UUID REFERENCES internal_group_messages(id) ON DELETE SET NULL,
  media_storage_key TEXT,
  file_link TEXT,
  file_name TEXT,
  width INT,
  height INT,
  pinned BOOLEAN NOT NULL DEFAULT FALSE,
  edited BOOLEAN NOT NULL DEFAULT FALSE,
  deleted BOOLEAN NOT NULL DEFAULT FALSE,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS internal_group_channel_reads (
  channel_id UUID NOT NULL REFERENCES internal_group_channels(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (channel_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_internal_groups_pos ON internal_groups(is_archived, position, name);
CREATE INDEX IF NOT EXISTS idx_internal_group_channels_group ON internal_group_channels(group_id, is_archived, position, name);
CREATE INDEX IF NOT EXISTS idx_internal_group_messages_channel_ts ON internal_group_messages(channel_id, timestamp DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_internal_group_messages_group_ts ON internal_group_messages(group_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_internal_group_messages_pinned ON internal_group_messages(channel_id) WHERE pinned = TRUE AND deleted = FALSE;

-- Seed inicial: servidor "Geral" (público para toda a empresa)
INSERT INTO internal_groups (name, slug, description, icon, color, visibility, position)
SELECT 'Geral', 'geral', 'Avisos gerais e alinhamentos de toda a equipe Sunny Soft', 'campaign', '#6366f1', 'public', 0
WHERE NOT EXISTS (SELECT 1 FROM internal_groups WHERE slug = 'geral');

INSERT INTO internal_group_channels (group_id, name, slug, topic, is_default, position)
SELECT g.id, 'geral', 'geral', 'Comunicados e conversas abertas de toda a equipe', TRUE, 0
FROM internal_groups g
WHERE g.slug = 'geral'
  AND NOT EXISTS (SELECT 1 FROM internal_group_channels c WHERE c.group_id = g.id AND c.slug = 'geral');

-- Seed de Mini-Servidores públicos para cada setor ativo de atendimento/equipe
INSERT INTO internal_groups (name, slug, description, icon, color, department_id, visibility, position)
SELECT
  d.name,
  LOWER(REGEXP_REPLACE(d.slug, '[^a-z0-9-]+', '-', 'g')),
  'Mini-servidor aberto do setor ' || d.name,
  CASE
    WHEN LOWER(d.slug) LIKE '%dev%' THEN 'code_blocks'
    WHEN LOWER(d.slug) LIKE '%suport%' THEN 'headset_mic'
    WHEN LOWER(d.slug) LIKE '%financ%' THEN 'payments'
    WHEN LOWER(d.slug) LIKE '%comerc%' THEN 'storefront'
    ELSE 'workspaces'
  END,
  COALESCE(NULLIF(d.color, ''), '#3b82f6'),
  d.id,
  'public',
  ROW_NUMBER() OVER (ORDER BY d.name ASC)
FROM departments d
WHERE d.is_active = TRUE
  AND LOWER(d.slug) <> 'user'
  AND NOT EXISTS (
    SELECT 1 FROM internal_groups g
    WHERE g.department_id = d.id
       OR g.slug = LOWER(REGEXP_REPLACE(d.slug, '[^a-z0-9-]+', '-', 'g'))
  );

-- Garante canal #geral em cada servidor criado acima
INSERT INTO internal_group_channels (group_id, name, slug, topic, is_default, position)
SELECT g.id, 'geral', 'geral', 'Canal principal de ' || g.name, TRUE, 0
FROM internal_groups g
WHERE NOT EXISTS (
  SELECT 1 FROM internal_group_channels c WHERE c.group_id = g.id AND c.is_default = TRUE
);

-- Migra grupos legados (internal_chats WHERE is_group = TRUE) e suas mensagens para as novas tabelas
DO $$
DECLARE
  rec RECORD;
  v_group_id UUID;
  v_channel_id UUID;
  v_slug TEXT;
BEGIN
  FOR rec IN
    SELECT id, COALESCE(NULLIF(name, ''), NULLIF(department, ''), 'Grupo') AS title,
           group_kind, department, created_by_id, created_at
    FROM internal_chats
    WHERE is_group = TRUE
  LOOP
    v_slug := LOWER(REGEXP_REPLACE(rec.title, '[^a-zA-Z0-9]+', '-', 'g'));
    v_slug := TRIM(BOTH '-' FROM v_slug);
    IF v_slug = '' THEN v_slug := 'grupo-' || SUBSTRING(rec.id::text FROM 1 FOR 8); END IF;

    -- Reaproveita servidor já existente pelo nome/slug (ex.: servidores de setor) ou cria novo servidor público
    SELECT id INTO v_group_id
    FROM internal_groups
    WHERE LOWER(name) = LOWER(rec.title) OR slug = v_slug
    LIMIT 1;

    IF v_group_id IS NULL THEN
      INSERT INTO internal_groups (name, slug, description, icon, color, visibility, position, created_by_id, created_at)
      VALUES (rec.title, v_slug, 'Grupo migrado do Chat Interno', 'groups', '#8b5cf6', 'public', 50, rec.created_by_id, rec.created_at)
      RETURNING id INTO v_group_id;

      INSERT INTO internal_group_channels (group_id, name, slug, topic, is_default, position, created_by_id)
      VALUES (v_group_id, 'geral', 'geral', 'Canal principal de ' || rec.title, TRUE, 0, rec.created_by_id)
      RETURNING id INTO v_channel_id;
    ELSE
      SELECT id INTO v_channel_id
      FROM internal_group_channels
      WHERE group_id = v_group_id
      ORDER BY is_default DESC, position ASC
      LIMIT 1;
    END IF;

    -- Copia participantes antigos como membros (mantendo o servidor público!)
    INSERT INTO internal_group_members (group_id, user_id, role, joined_at)
    SELECT v_group_id, p.user_id,
           CASE WHEN p.user_id = rec.created_by_id THEN 'owner' ELSE 'member' END,
           p.joined_at
    FROM internal_chat_participants p
    WHERE p.chat_id = rec.id
    ON CONFLICT DO NOTHING;

    -- Migra mensagens do grupo preservando os IDs (para manter replies e links de mídia consistentes)
    INSERT INTO internal_group_messages (
      id, group_id, channel_id, sender_id, sender_name, sender_department,
      body, type, media_storage_key, file_link, file_name, width, height,
      edited, deleted, timestamp, created_at
    )
    SELECT
      m.id,
      v_group_id,
      v_channel_id,
      m.sender_id,
      COALESCE(u.username, 'Equipe'),
      COALESCE(u.department, ''),
      m.body,
      m.type,
      m.media_storage_key,
      CASE
        WHEN m.media_storage_key IS NOT NULL THEN '/api/internal-groups/messages/' || m.id::text || '/media'
        ELSE m.file_link
      END,
      m.file_name,
      m.width,
      m.height,
      m.edited,
      m.deleted,
      m.timestamp,
      m.created_at
    FROM internal_messages m
    LEFT JOIN users u ON u.id = m.sender_id
    WHERE m.chat_id = rec.id
    ON CONFLICT (id) DO NOTHING;

    -- Restaura referências reply_to_message_id dentro do mesmo grupo
    UPDATE internal_group_messages gm
    SET reply_to_message_id = m.reply_to_message_id
    FROM internal_messages m
    WHERE gm.id = m.id
      AND m.chat_id = rec.id
      AND m.reply_to_message_id IS NOT NULL
      AND EXISTS (SELECT 1 FROM internal_group_messages r WHERE r.id = m.reply_to_message_id);
  END LOOP;

  -- Remove apenas os registros de grupo das tabelas de DMs (preserva 100% das conversas 1:1)
  DELETE FROM internal_chats WHERE is_group = TRUE;
END $$;
