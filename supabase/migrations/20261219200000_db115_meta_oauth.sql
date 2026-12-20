-- DB-115: estado OAuth Meta, consumo atomico e permissoes da plataforma.
-- Este arquivo nao altera DB-107 a DB-114.

BEGIN;

CREATE TABLE IF NOT EXISTS public.marketing_oauth_states (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nonce_hash TEXT NOT NULL,
  empresa_id UUID NOT NULL,
  actor_auth_user_id UUID NOT NULL,
  redirect_uri_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT marketing_oauth_states_empresa_fk
    FOREIGN KEY (empresa_id)
    REFERENCES public.empresas(id)
    ON DELETE CASCADE,

  CONSTRAINT marketing_oauth_states_actor_fk
    FOREIGN KEY (actor_auth_user_id)
    REFERENCES auth.users(id)
    ON DELETE CASCADE,

  CONSTRAINT marketing_oauth_states_nonce_hash_not_empty
    CHECK (char_length(trim(nonce_hash)) > 0),

  CONSTRAINT marketing_oauth_states_redirect_hash_not_empty
    CHECK (char_length(trim(redirect_uri_hash)) > 0),

  CONSTRAINT marketing_oauth_states_expiry_check
    CHECK (expires_at > created_at),

  CONSTRAINT marketing_oauth_states_nonce_unique
    UNIQUE (nonce_hash)
);

CREATE INDEX IF NOT EXISTS idx_marketing_oauth_states_empresa_expiry
  ON public.marketing_oauth_states (empresa_id, expires_at);

CREATE INDEX IF NOT EXISTS idx_marketing_oauth_states_consumption
  ON public.marketing_oauth_states (consumed_at, expires_at);

ALTER TABLE public.marketing_oauth_states
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.marketing_oauth_states
  FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.marketing_oauth_states
  FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.marketing_oauth_states
  TO service_role;

CREATE OR REPLACE FUNCTION public.consume_marketing_oauth_state(
  p_nonce_hash text,
  p_empresa_id uuid,
  p_actor_auth_user_id uuid,
  p_redirect_uri_hash text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_state_id uuid;
BEGIN
  IF pg_catalog.btrim(coalesce(p_nonce_hash, '')) = ''
     OR p_empresa_id IS NULL
     OR p_actor_auth_user_id IS NULL
     OR pg_catalog.btrim(coalesce(p_redirect_uri_hash, '')) = ''
  THEN
    RETURN NULL;
  END IF;

  UPDATE public.marketing_oauth_states state
  SET consumed_at = pg_catalog.now()
  WHERE state.nonce_hash = p_nonce_hash
    AND state.empresa_id = p_empresa_id
    AND state.actor_auth_user_id = p_actor_auth_user_id
    AND state.redirect_uri_hash = p_redirect_uri_hash
    AND state.consumed_at IS NULL
    AND state.expires_at > pg_catalog.now()
  RETURNING state.id
  INTO v_state_id;

  RETURN v_state_id;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_marketing_oauth_state(text, uuid, uuid, text)
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.consume_marketing_oauth_state(text, uuid, uuid, text)
  TO service_role;

INSERT INTO public.permissions (
  module,
  action,
  code,
  description,
  is_active
)
VALUES
  (
    'marketing.platforms',
    'create',
    'marketing.platforms.create',
    'Permite iniciar e criar ligações Meta de Marketing.',
    true
  ),
  (
    'marketing.platforms',
    'edit',
    'marketing.platforms.edit',
    'Permite gerir, reconectar ou desconectar ligações Meta de Marketing.',
    true
  )
ON CONFLICT (code) DO UPDATE
SET
  module = EXCLUDED.module,
  action = EXCLUDED.action,
  description = EXCLUDED.description,
  is_active = true,
  updated_at = now();

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p
  ON p.code IN (
    'marketing.platforms.create',
    'marketing.platforms.edit'
  )
WHERE upper(r.code) = 'ADMIN'
  AND r.is_active = true
  AND p.is_active = true
ON CONFLICT DO NOTHING;

COMMIT;
