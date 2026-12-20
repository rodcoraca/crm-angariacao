-- DB-114: hardening central de RBAC e protecao sensivel da tabela usuarios.
-- Este arquivo nao altera DB-110, DB-111, DB-112 ou DB-113.

BEGIN;

CREATE OR REPLACE FUNCTION public.osflow_has_permission(
  p_permission_code text,
  p_empresa_id uuid,
  p_actor_auth_user_id uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_auth_user_id uuid;
  v_profile_company_id uuid;
  v_is_service_role boolean;
  v_jwt_role text;
BEGIN
  IF p_permission_code IS NULL
     OR pg_catalog.btrim(p_permission_code) = ''
     OR p_empresa_id IS NULL
  THEN
    RETURN false;
  END IF;

  v_jwt_role :=
    pg_catalog.lower(
      pg_catalog.coalesce(
        pg_catalog.current_setting('request.jwt.claim.role', true),
        ''
      )
    );
  v_is_service_role := v_jwt_role = 'service_role';

  IF v_is_service_role THEN
    v_actor_auth_user_id := p_actor_auth_user_id;
  ELSE
    v_actor_auth_user_id := auth.uid();

    IF p_actor_auth_user_id IS NOT NULL
       AND p_actor_auth_user_id IS DISTINCT FROM v_actor_auth_user_id
    THEN
      RETURN false;
    END IF;
  END IF;

  IF v_actor_auth_user_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT u.empresa_id
  INTO v_profile_company_id
  FROM public.usuarios u
  WHERE u.auth_user_id = v_actor_auth_user_id
    AND u.ativo = true
    AND u.account_status = 'active'
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r
      ON r.id = ur.role_id
    WHERE ur.user_id = v_actor_auth_user_id
      AND r.is_active = true
      AND pg_catalog.upper(r.code) = 'ADMIN'
      AND ur.empresa_id IS NULL
  ) THEN
    RETURN true;
  END IF;

  IF v_profile_company_id IS DISTINCT FROM p_empresa_id THEN
    RETURN false;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r
      ON r.id = ur.role_id
    WHERE ur.user_id = v_actor_auth_user_id
      AND r.is_active = true
      AND pg_catalog.upper(r.code) = 'ADMIN'
      AND (
        ur.empresa_id IS NULL
        OR ur.empresa_id = p_empresa_id
      )
  ) THEN
    RETURN true;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r
      ON r.id = ur.role_id
    JOIN public.role_permissions rp
      ON rp.role_id = ur.role_id
    JOIN public.permissions p
      ON p.id = rp.permission_id
    WHERE ur.user_id = v_actor_auth_user_id
      AND r.is_active = true
      AND p.is_active = true
      AND p.code = p_permission_code
      AND (
        ur.empresa_id IS NULL
        OR ur.empresa_id = p_empresa_id
      )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.osflow_has_permission(text, uuid, uuid)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.osflow_has_permission(text, uuid, uuid)
TO authenticated, service_role;


DROP POLICY IF EXISTS marketing_integrations_select
  ON public.marketing_integrations;

CREATE POLICY marketing_integrations_select
  ON public.marketing_integrations
  FOR SELECT
  TO authenticated
  USING (
    empresa_id = public.current_empresa_id()
    AND public.osflow_has_permission(
      'marketing.platforms.view',
      public.current_empresa_id()
    )
  );

DROP POLICY IF EXISTS marketing_pages_select
  ON public.marketing_pages;

CREATE POLICY marketing_pages_select
  ON public.marketing_pages
  FOR SELECT
  TO authenticated
  USING (
    empresa_id = public.current_empresa_id()
    AND public.osflow_has_permission(
      'marketing.platforms.view',
      public.current_empresa_id()
    )
  );

DROP POLICY IF EXISTS marketing_forms_select
  ON public.marketing_forms;

CREATE POLICY marketing_forms_select
  ON public.marketing_forms
  FOR SELECT
  TO authenticated
  USING (
    empresa_id = public.current_empresa_id()
    AND public.osflow_has_permission(
      'marketing.platforms.view',
      public.current_empresa_id()
    )
  );

DROP POLICY IF EXISTS marketing_lead_events_select
  ON public.marketing_lead_events;

CREATE POLICY marketing_lead_events_select
  ON public.marketing_lead_events
  FOR SELECT
  TO authenticated
  USING (
    empresa_id = public.current_empresa_id()
    AND public.osflow_has_permission(
      'marketing.leads.view',
      public.current_empresa_id()
    )
  );


CREATE OR REPLACE FUNCTION public.guard_usuarios_sensitive_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_actor_auth_user_id uuid;
  v_sensitive_changed boolean;
BEGIN
  IF pg_catalog.lower(pg_catalog.coalesce(current_user::text, '')) = 'service_role' THEN
    RETURN NEW;
  END IF;

  v_actor_auth_user_id := auth.uid();

  IF v_actor_auth_user_id IS NULL THEN
    RAISE EXCEPTION 'usuarios_update_unauthorized'
      USING ERRCODE = '42501';
  END IF;

  v_sensitive_changed :=
    NEW.empresa_id IS DISTINCT FROM OLD.empresa_id
    OR NEW.ativo IS DISTINCT FROM OLD.ativo
    OR NEW.account_status IS DISTINCT FROM OLD.account_status
    OR NEW.permissoes IS DISTINCT FROM OLD.permissoes
    OR NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id;

  IF NOT v_sensitive_changed THEN
    RETURN NEW;
  END IF;

  IF OLD.auth_user_id IS NOT DISTINCT FROM v_actor_auth_user_id THEN
    RAISE EXCEPTION 'usuarios_self_sensitive_update_denied'
      USING ERRCODE = '42501';
  END IF;

  IF NOT public.osflow_has_permission(
    'users.edit',
    OLD.empresa_id,
    v_actor_auth_user_id
  ) THEN
    RAISE EXCEPTION 'usuarios_update_permission_denied'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.empresa_id IS DISTINCT FROM OLD.empresa_id
     AND NOT public.osflow_has_permission(
       'users.edit',
       NEW.empresa_id,
       v_actor_auth_user_id
     )
  THEN
    RAISE EXCEPTION 'usuarios_update_target_tenant_denied'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_usuarios_sensitive_update()
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.guard_usuarios_sensitive_update()
TO authenticated, service_role;

DROP TRIGGER IF EXISTS guard_usuarios_sensitive_update
  ON public.usuarios;

CREATE TRIGGER guard_usuarios_sensitive_update
BEFORE UPDATE ON public.usuarios
FOR EACH ROW
EXECUTE FUNCTION public.guard_usuarios_sensitive_update();

COMMIT;
