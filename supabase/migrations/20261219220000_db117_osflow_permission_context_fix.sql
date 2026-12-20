-- DB-117: correcao do contexto de osflow_has_permission.
-- Preserva integralmente a logica RBAC da DB-116.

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
      coalesce(
        nullif(
          pg_catalog.current_setting('request.jwt.claim.role', true),
          ''
        ),
        nullif(auth.jwt() ->> 'role', ''),
        ''
      )
    );
  v_is_service_role := v_jwt_role = 'service_role';

  IF v_is_service_role THEN
    IF p_actor_auth_user_id IS NULL THEN
      RETURN false;
    END IF;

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

COMMIT;
