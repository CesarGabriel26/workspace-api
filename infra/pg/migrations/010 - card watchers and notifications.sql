-- 010: Watchers (Seguir cards), Activity Feed e Notificações estilo Trello (Desenvolvimentos + Tarefas)

CREATE TABLE IF NOT EXISTS work_item_watchers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type VARCHAR(32) NOT NULL CHECK (entity_type IN ('development', 'task')),
  entity_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (entity_type, entity_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_work_item_watchers_entity
  ON work_item_watchers (entity_type, entity_id);

CREATE INDEX IF NOT EXISTS idx_work_item_watchers_user
  ON work_item_watchers (user_id, entity_type);

CREATE TABLE IF NOT EXISTS work_item_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type VARCHAR(32) NOT NULL CHECK (entity_type IN ('development', 'task')),
  entity_id UUID NOT NULL,
  action_type VARCHAR(48) NOT NULL,
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_name VARCHAR(160) NOT NULL,
  message TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_work_item_activities_entity
  ON work_item_activities (entity_type, entity_id, created_at DESC);

CREATE TABLE IF NOT EXISTS workspace_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entity_type VARCHAR(32) NOT NULL CHECK (entity_type IN ('development', 'task')),
  entity_id UUID NOT NULL,
  activity_id UUID REFERENCES work_item_activities(id) ON DELETE SET NULL,
  card_code VARCHAR(64) NOT NULL DEFAULT '',
  card_title TEXT NOT NULL,
  board_label VARCHAR(160) NOT NULL DEFAULT '',
  list_label VARCHAR(160) NOT NULL DEFAULT '',
  started_at TIMESTAMPTZ,
  action_type VARCHAR(48) NOT NULL,
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_name VARCHAR(160) NOT NULL,
  message TEXT NOT NULL,
  read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workspace_notifications_user_unread
  ON workspace_notifications (user_id, read, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_workspace_notifications_entity
  ON workspace_notifications (entity_type, entity_id);

-- Backfill: inscreve automaticamente criadores e responsáveis atuais como seguidores das demandas e tarefas abertas
INSERT INTO work_item_watchers (entity_type, entity_id, user_id)
SELECT 'development', d.id, d.created_by_id
FROM developments d
WHERE d.created_by_id IS NOT NULL
ON CONFLICT (entity_type, entity_id, user_id) DO NOTHING;

INSERT INTO work_item_watchers (entity_type, entity_id, user_id)
SELECT 'development', d.id, d.assigned_to_id
FROM developments d
WHERE d.assigned_to_id IS NOT NULL
ON CONFLICT (entity_type, entity_id, user_id) DO NOTHING;

INSERT INTO work_item_watchers (entity_type, entity_id, user_id)
SELECT 'task', t.id, t.created_by_id
FROM tasks t
WHERE t.created_by_id IS NOT NULL
ON CONFLICT (entity_type, entity_id, user_id) DO NOTHING;

INSERT INTO work_item_watchers (entity_type, entity_id, user_id)
SELECT 'task', t.id, t.assigned_to_id
FROM tasks t
WHERE t.assigned_to_id IS NOT NULL
ON CONFLICT (entity_type, entity_id, user_id) DO NOTHING;
