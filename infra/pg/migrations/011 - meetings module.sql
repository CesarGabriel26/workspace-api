-- 011: Módulo de Reuniões estilo Whisperflow (gravação só áudio, transcrição, filtro de assuntos paralelos e ações 1-clique)

CREATE TABLE IF NOT EXISTS meetings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(255) NOT NULL,
  agenda TEXT NOT NULL DEFAULT '',
  company_id UUID REFERENCES companies(id) ON DELETE SET NULL,
  system_id UUID REFERENCES systems(id) ON DELETE SET NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'uploading'
    CHECK (status IN ('uploading', 'transcribing', 'summarizing', 'ready', 'failed')),
  audio_storage_key TEXT,
  audio_file_name VARCHAR(255),
  audio_mime_type VARCHAR(120),
  audio_size_bytes BIGINT NOT NULL DEFAULT 0,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  delete_audio_after_processing BOOLEAN NOT NULL DEFAULT FALSE,
  transcript_segments JSONB NOT NULL DEFAULT '[]'::jsonb,
  transcript_text TEXT NOT NULL DEFAULT '',
  executive_summary TEXT NOT NULL DEFAULT '',
  topics JSONB NOT NULL DEFAULT '[]'::jsonb,
  decisions JSONB NOT NULL DEFAULT '[]'::jsonb,
  filtered_out_count INTEGER NOT NULL DEFAULT 0,
  filtered_out_notes TEXT NOT NULL DEFAULT '',
  visibility VARCHAR(24) NOT NULL DEFAULT 'team' CHECK (visibility IN ('team', 'private')),
  created_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_by_name VARCHAR(160) NOT NULL DEFAULT '',
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_meetings_created_at ON meetings (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_meetings_company ON meetings (company_id) WHERE company_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_meetings_system ON meetings (system_id) WHERE system_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS meeting_action_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id UUID NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  suggested_type VARCHAR(32) NOT NULL DEFAULT 'task'
    CHECK (suggested_type IN ('task', 'dev_request', 'kb_article')),
  suggested_owner_id UUID REFERENCES users(id) ON DELETE SET NULL,
  suggested_owner_name VARCHAR(160) NOT NULL DEFAULT '',
  suggested_system_id UUID REFERENCES systems(id) ON DELETE SET NULL,
  suggested_due_date DATE,
  status VARCHAR(24) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'converted', 'dismissed')),
  converted_entity_type VARCHAR(32),
  converted_entity_id UUID,
  converted_entity_code VARCHAR(80),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_meeting_action_items_meeting ON meeting_action_items (meeting_id, created_at ASC);
