-- @up
-- =============================================================================
-- 007 - Cor dos Departamentos (para logo SVG dinâmica e indicadores de UI)
-- =============================================================================

ALTER TABLE departments
    ADD COLUMN IF NOT EXISTS color VARCHAR(40) NOT NULL DEFAULT '#64748b';

UPDATE departments SET color = '#3b82f6' WHERE slug = 'suporte';
UPDATE departments SET color = '#10b981' WHERE slug = 'financeiro';
UPDATE departments SET color = '#f59e0b' WHERE slug = 'comercial';
UPDATE departments SET color = '#0b0e14' WHERE slug = 'desenvolvedor';
UPDATE departments SET color = '#64748b' WHERE slug = 'user';

-- @down
ALTER TABLE departments
    DROP COLUMN IF EXISTS color;
