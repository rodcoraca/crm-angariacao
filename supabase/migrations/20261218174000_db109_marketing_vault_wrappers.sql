-- DB-109: wrappers RPC mínimas para gerir credenciais Meta no Supabase Vault.
-- Estas funções são exclusivamente executáveis por service_role.
-- Não expõem o schema vault ao PostgREST e não devolvem segredos em mutações.

BEGIN;

CREATE OR REPLACE FUNCTION public.marketing_vault_create_secret(
  p_empresa_id uuid,
  p_integration_id uuid,
  p_secret text,
  p_name text DEFAULT NULL,
  p_description text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_secret_id uuid;
  v_existing_secret_id uuid;
BEGIN
  IF p_empresa_id IS NULL OR p_integration_id IS NULL THEN
    RAISE EXCEPTION 'marketing_vault_invalid_parameters';
  END IF;

  IF p_secret IS NULL OR pg_catalog.char_length(pg_catalog.btrim(p_secret)) = 0 THEN
    RAISE EXCEPTION 'marketing_vault_secret_required';
  END IF;

  SELECT mi.credential_secret_id
  INTO v_existing_secret_id
  FROM public.marketing_integrations mi
  WHERE mi.id = p_integration_id
    AND mi.empresa_id = p_empresa_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'marketing_vault_integration_not_found';
  END IF;

  IF v_existing_secret_id IS NOT NULL THEN
    RAISE EXCEPTION 'marketing_vault_secret_already_exists';
  END IF;

  v_secret_id := vault.create_secret(
    p_secret,
    p_name,
    p_description,
    NULL
  );

  UPDATE public.marketing_integrations
  SET credential_secret_id = v_secret_id,
      updated_at = pg_catalog.now()
  WHERE id = p_integration_id
    AND empresa_id = p_empresa_id;

  RETURN v_secret_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION
  public.marketing_vault_create_secret(
    uuid, uuid, text, text, text
  )
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.marketing_vault_create_secret(
    uuid, uuid, text, text, text
  )
TO service_role;


CREATE OR REPLACE FUNCTION public.marketing_vault_read_secret(
  p_empresa_id uuid,
  p_integration_id uuid,
  p_secret_id uuid
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_secret text;
BEGIN
  IF p_empresa_id IS NULL OR p_integration_id IS NULL OR p_secret_id IS NULL THEN
    RAISE EXCEPTION 'marketing_vault_invalid_parameters';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.marketing_integrations mi
    WHERE mi.id = p_integration_id
      AND mi.empresa_id = p_empresa_id
      AND mi.credential_secret_id = p_secret_id
  ) THEN
    RAISE EXCEPTION 'marketing_vault_integration_secret_mismatch';
  END IF;

  SELECT ds.decrypted_secret
  INTO v_secret
  FROM vault.decrypted_secrets ds
  WHERE ds.id = p_secret_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'marketing_vault_secret_not_found';
  END IF;

  RETURN v_secret;
END;
$$;

REVOKE EXECUTE ON FUNCTION
  public.marketing_vault_read_secret(
    uuid, uuid, uuid
  )
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.marketing_vault_read_secret(
    uuid, uuid, uuid
  )
TO service_role;


CREATE OR REPLACE FUNCTION public.marketing_vault_update_secret(
  p_empresa_id uuid,
  p_integration_id uuid,
  p_secret_id uuid,
  p_secret text,
  p_name text DEFAULT NULL,
  p_description text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_updated integer;
BEGIN
  IF p_empresa_id IS NULL OR p_integration_id IS NULL OR p_secret_id IS NULL THEN
    RAISE EXCEPTION 'marketing_vault_invalid_parameters';
  END IF;

  IF p_secret IS NULL OR pg_catalog.char_length(pg_catalog.btrim(p_secret)) = 0 THEN
    RAISE EXCEPTION 'marketing_vault_secret_required';
  END IF;

  UPDATE public.marketing_integrations
  SET updated_at = pg_catalog.now()
  WHERE id = p_integration_id
    AND empresa_id = p_empresa_id
    AND credential_secret_id = p_secret_id;

  GET DIAGNOSTICS v_updated = ROW_COUNT;

  IF v_updated <> 1 THEN
    RAISE EXCEPTION 'marketing_vault_integration_secret_mismatch';
  END IF;

  PERFORM vault.update_secret(
    p_secret_id,
    p_secret,
    p_name,
    p_description,
    NULL
  );

  RETURN true;
END;
$$;

REVOKE EXECUTE ON FUNCTION
  public.marketing_vault_update_secret(
    uuid, uuid, uuid, text, text, text
  )
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.marketing_vault_update_secret(
    uuid, uuid, uuid, text, text, text
  )
TO service_role;


CREATE OR REPLACE FUNCTION public.marketing_vault_delete_secret(
  p_empresa_id uuid,
  p_integration_id uuid,
  p_secret_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_deleted integer;
BEGIN
  IF p_empresa_id IS NULL OR p_integration_id IS NULL OR p_secret_id IS NULL THEN
    RAISE EXCEPTION 'marketing_vault_invalid_parameters';
  END IF;

  UPDATE public.marketing_integrations
  SET credential_secret_id = NULL,
      updated_at = pg_catalog.now()
  WHERE id = p_integration_id
    AND empresa_id = p_empresa_id
    AND credential_secret_id = p_secret_id;

  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  IF v_deleted <> 1 THEN
    RAISE EXCEPTION 'marketing_vault_integration_secret_mismatch';
  END IF;

  DELETE FROM vault.secrets
  WHERE id = p_secret_id;

  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  IF v_deleted <> 1 THEN
    RAISE EXCEPTION 'marketing_vault_secret_not_found';
  END IF;

  RETURN true;
END;
$$;

REVOKE EXECUTE ON FUNCTION
  public.marketing_vault_delete_secret(
    uuid, uuid, uuid
  )
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.marketing_vault_delete_secret(
    uuid, uuid, uuid
  )
TO service_role;

COMMIT;
