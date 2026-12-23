-- 013 - Novos status de tarefas (Novo, Ciência, Agendado, Cancelado, Concluído) e sequência curta TSK-YYYY-NNNN

CREATE SEQUENCE IF NOT EXISTS seq_task_code START 1;

DO $$
DECLARE
  v_constraint TEXT;
  v_max_seq BIGINT;
BEGIN
  -- Remove a constraint inline antiga da coluna tasks.status (caso exista)
  SELECT conname
    INTO v_constraint
    FROM pg_constraint
   WHERE conrelid = 'tasks'::regclass
     AND contype = 'c'
     AND pg_get_constraintdef(oid) ILIKE '%status%';

  IF v_constraint IS NOT NULL THEN
    EXECUTE format('ALTER TABLE tasks DROP CONSTRAINT %I', v_constraint);
  END IF;

  -- Migra registros com status legados ('Hoje' -> 'Novo', 'Vencido' -> 'Agendado' se tiver prazo ou 'Novo')
  UPDATE tasks
     SET status = 'Novo'
   WHERE status = 'Hoje';

  UPDATE tasks
     SET status = CASE WHEN scheduled_date IS NOT NULL THEN 'Agendado' ELSE 'Novo' END
   WHERE status = 'Vencido';

  ALTER TABLE tasks
    ALTER COLUMN status SET DEFAULT 'Novo';

  ALTER TABLE tasks
    ADD CONSTRAINT chk_tasks_status
    CHECK (status IN ('Novo', 'Ciência', 'Agendado', 'Cancelado', 'Concluído'));

  -- Sincroniza a sequência seq_task_code caso já existam códigos no padrão TSK-YYYY-NNNN
  SELECT MAX((regexp_match(task_code, '^TSK-[0-9]{4}-([0-9]+)$'))[1]::bigint)
    INTO v_max_seq
    FROM tasks
   WHERE task_code ~ '^TSK-[0-9]{4}-[0-9]+$';

  IF v_max_seq IS NOT NULL AND v_max_seq > 0 THEN
    PERFORM setval('seq_task_code', v_max_seq, true);
  END IF;
END $$;
