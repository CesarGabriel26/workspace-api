-- 014 - Amplia entity_type em notificações/atividades para suportar Solicitações, Notas Internas (Tickets) e Canais Internos

DO $$
DECLARE
  v_table TEXT;
  v_constraint TEXT;
BEGIN
  FOREACH v_table IN ARRAY ARRAY['work_item_watchers', 'work_item_activities', 'workspace_notifications'] LOOP
    SELECT conname
      INTO v_constraint
      FROM pg_constraint
     WHERE conrelid = v_table::regclass
       AND contype = 'c'
       AND pg_get_constraintdef(oid) ILIKE '%entity_type%';

    IF v_constraint IS NOT NULL THEN
      EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', v_table, v_constraint);
    END IF;

    EXECUTE format(
      'ALTER TABLE %I ADD CONSTRAINT %I CHECK (entity_type IN (''development'', ''task'', ''dev_request'', ''ticket'', ''internal_channel''))',
      v_table,
      'chk_' || v_table || '_entity_type'
    );
  END LOOP;
END $$;
