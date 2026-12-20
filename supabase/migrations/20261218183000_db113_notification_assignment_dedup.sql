-- DB-113: deduplicacao minima de emails de atribuicao por alertId.
-- Reutiliza notification_queue; nao cria uma tabela paralela.

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.notification_queue') IS NOT NULL THEN
    CREATE UNIQUE INDEX IF NOT EXISTS idx_notification_queue_lead_assignment_alert_unique
      ON public.notification_queue (((metadata->>'alertId')))
      WHERE type = 'lead_assignment_email'
        AND metadata ? 'alertId';
  END IF;
END;
$$;

COMMIT;
