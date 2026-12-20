BEGIN;

-- Garante que o scheduler nocturno tenha a periodicidade definida no Dashboard.
-- Executa a Edge Function a cada 10 minutos, entre 01:00 e 06:00 em Portugal.
-- A propria Edge Function valida a janela Europe/Lisbon e evita ciclos duplicados.

DO $$
DECLARE
  v_project_url text;
  v_service_role_key text;
BEGIN
  IF to_regnamespace('cron') IS NULL OR to_regnamespace('net') IS NULL THEN
    RAISE NOTICE 'pg_cron ou pg_net nao esta disponivel neste projeto.';
    RETURN;
  END IF;

  IF to_regclass('vault.decrypted_secrets') IS NULL THEN
    RAISE NOTICE 'Vault nao esta disponivel neste projeto.';
    RETURN;
  END IF;

  SELECT decrypted_secret
  INTO v_project_url
  FROM vault.decrypted_secrets
  WHERE name = 'project_url'
  LIMIT 1;

  SELECT decrypted_secret
  INTO v_service_role_key
  FROM vault.decrypted_secrets
  WHERE name = 'service_role_key'
  LIMIT 1;

  IF COALESCE(v_project_url, '') = '' OR COALESCE(v_service_role_key, '') = '' THEN
    RAISE NOTICE 'Secrets project_url ou service_role_key em falta no Vault.';
    RETURN;
  END IF;

  PERFORM cron.unschedule(jobid)
  FROM cron.job
  WHERE jobname = 'provider-availability-scheduler';

  PERFORM cron.schedule(
    'provider-availability-scheduler',
    '*/5 * * * *',
    $cron$
    SELECT net.http_post(
      url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
        || '/functions/v1/provider-availability-scheduler',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' ||
          (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'service_role_key')
      ),
      body := '{}'::jsonb
    ) AS request_id;
    $cron$
  );
END;
$$;

COMMIT;
