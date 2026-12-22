-- @up
-- =============================================================================
-- 008 - Base de Conhecimento (Documentos no + Revisões + Permissões)
-- =============================================================================

CREATE TABLE IF NOT EXISTS kb_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(120) NOT NULL,
    slug VARCHAR(140) NOT NULL UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    legacy_id INTEGER UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_kb_categories_order ON kb_categories (sort_order ASC, name ASC);

DROP TRIGGER IF EXISTS trg_kb_categories_updated_at ON kb_categories;
CREATE TRIGGER trg_kb_categories_updated_at
    BEFORE UPDATE ON kb_categories
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =============================================================================
-- Artigos / Revisões da Base de Conhecimento
-- O HTML gerado pelo Quill é persistido no Object Storage (RustFS/S3) via
-- content_storage_key. O texto puro é indexado no PostgreSQL para busca.
-- =============================================================================
CREATE TABLE IF NOT EXISTS kb_articles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1,
    revised_from_id UUID REFERENCES kb_articles(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(160) NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    content_storage_key TEXT,
    content_text TEXT NOT NULL DEFAULT '',
    tags TEXT[] NOT NULL DEFAULT '{}',
    category_id UUID NOT NULL REFERENCES kb_categories(id) ON DELETE RESTRICT,
    visibility VARCHAR(20) NOT NULL DEFAULT 'publico'
        CHECK (visibility IN ('publico', 'interno')),
    allowed_department_ids UUID[] NOT NULL DEFAULT '{}',
    allowed_user_ids UUID[] NOT NULL DEFAULT '{}',
    permissions_updated_at TIMESTAMPTZ,
    permissions_updated_by VARCHAR(120) NOT NULL DEFAULT '',
    status VARCHAR(20) NOT NULL DEFAULT 'em_edicao'
        CHECK (status IN ('em_edicao', 'publicado', 'revogado')),
    author VARCHAR(120) NOT NULL DEFAULT '',
    created_by VARCHAR(120) NOT NULL DEFAULT '',
    created_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
    published_at TIMESTAMPTZ,
    published_by VARCHAR(120) NOT NULL DEFAULT '',
    revoked_at TIMESTAMPTZ,
    revoked_by VARCHAR(120) NOT NULL DEFAULT '',
    revoke_reason TEXT NOT NULL DEFAULT '',
    change_note TEXT NOT NULL DEFAULT '',
    attachment_url TEXT NOT NULL DEFAULT '',
    views INTEGER NOT NULL DEFAULT 0,
    legacy_id INTEGER,
    search_vector TSVECTOR,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_kb_articles_document_revision UNIQUE (document_id, revision)
);

-- Apenas uma revisão publicada por documento e por slug, e no máximo um rascunho em edição por documento
CREATE UNIQUE INDEX IF NOT EXISTS uq_kb_articles_one_published_per_document
    ON kb_articles (document_id)
    WHERE status = 'publicado';

CREATE UNIQUE INDEX IF NOT EXISTS uq_kb_articles_one_published_per_slug
    ON kb_articles (slug)
    WHERE status = 'publicado';

CREATE UNIQUE INDEX IF NOT EXISTS uq_kb_articles_one_draft_per_document
    ON kb_articles (document_id)
    WHERE status = 'em_edicao';

CREATE INDEX IF NOT EXISTS idx_kb_articles_category_status_vis
    ON kb_articles (category_id, status, visibility, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_kb_articles_document_rev
    ON kb_articles (document_id, revision DESC);

CREATE INDEX IF NOT EXISTS idx_kb_articles_slug
    ON kb_articles (slug);

CREATE INDEX IF NOT EXISTS idx_kb_articles_legacy_id
    ON kb_articles (legacy_id)
    WHERE legacy_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_kb_articles_search_vector
    ON kb_articles USING GIN (search_vector);

CREATE INDEX IF NOT EXISTS idx_kb_articles_title_trgm
    ON kb_articles USING GIN (title gin_trgm_ops);

CREATE OR REPLACE FUNCTION update_kb_article_search_vector()
RETURNS TRIGGER AS $$
BEGIN
    NEW.search_vector :=
        setweight(to_tsvector('portuguese', unaccent(coalesce(NEW.title, ''))), 'A') ||
        setweight(to_tsvector('portuguese', unaccent(coalesce(array_to_string(NEW.tags, ' '), ''))), 'B') ||
        setweight(to_tsvector('portuguese', unaccent(coalesce(NEW.summary, ''))), 'C') ||
        setweight(to_tsvector('portuguese', unaccent(coalesce(NEW.content_text, ''))), 'D');
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_kb_articles_search_vector ON kb_articles;
CREATE TRIGGER trg_kb_articles_search_vector
    BEFORE INSERT OR UPDATE OF title, tags, summary, content_text ON kb_articles
    FOR EACH ROW EXECUTE FUNCTION update_kb_article_search_vector();

DROP TRIGGER IF EXISTS trg_kb_articles_updated_at ON kb_articles;
CREATE TRIGGER trg_kb_articles_updated_at
    BEFORE UPDATE ON kb_articles
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =============================================================================
-- Anexos de artigos salvos no
-- =============================================================================
CREATE TABLE IF NOT EXISTS kb_attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    article_id UUID NOT NULL REFERENCES kb_articles(id) ON DELETE CASCADE,
    document_id UUID NOT NULL,
    storage_key TEXT NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    mime_type VARCHAR(120) NOT NULL DEFAULT 'application/octet-stream',
    size_bytes BIGINT NOT NULL DEFAULT 0,
    uploaded_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
    uploaded_by_name VARCHAR(120) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_kb_attachments_article_id ON kb_attachments (article_id);
CREATE INDEX IF NOT EXISTS idx_kb_attachments_document_id ON kb_attachments (document_id);
CREATE INDEX IF NOT EXISTS idx_kb_attachments_storage_key ON kb_attachments (storage_key);

-- =============================================================================
-- Mídias embutidas nos documentos Quill (imagens/arquivos no)
-- =============================================================================
CREATE TABLE IF NOT EXISTS kb_media (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID,
    storage_key TEXT NOT NULL UNIQUE,
    file_name VARCHAR(255) NOT NULL,
    mime_type VARCHAR(120) NOT NULL DEFAULT 'application/octet-stream',
    size_bytes BIGINT NOT NULL DEFAULT 0,
    uploaded_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_kb_media_document_id ON kb_media (document_id) WHERE document_id IS NOT NULL;

-- @down
DROP TABLE IF EXISTS kb_media;
DROP TABLE IF EXISTS kb_attachments;
DROP TRIGGER IF EXISTS trg_kb_articles_updated_at ON kb_articles;
DROP TRIGGER IF EXISTS trg_kb_articles_search_vector ON kb_articles;
DROP FUNCTION IF EXISTS update_kb_article_search_vector();
DROP TABLE IF EXISTS kb_articles;
DROP TRIGGER IF EXISTS trg_kb_categories_updated_at ON kb_categories;
DROP TABLE IF EXISTS kb_categories;
