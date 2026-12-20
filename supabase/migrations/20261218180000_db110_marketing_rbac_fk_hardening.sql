-- DB-110: autorização RBAC de leitura do Marketing e integridade CRM composta.
-- Atualiza apenas as policies SELECT das quatro tabelas Marketing e a associação CRM.

BEGIN;

-- Aborta antes de alterar a estrutura se existirem associações CRM entre empresas.
DO $$
DECLARE
  v_invalid_count integer;
BEGIN
  SELECT count(*)
  INTO v_invalid_count
  FROM public.marketing_lead_events mle
  LEFT JOIN public.leads l
    ON l.id = mle.crm_lead_id
  WHERE mle.crm_lead_id IS NOT NULL
    AND (
      l.id IS NULL
      OR l.empresa_id IS DISTINCT FROM mle.empresa_id
    );

  IF v_invalid_count > 0 THEN
    RAISE EXCEPTION
      'DB-110: existem % referencia(s) CRM do Marketing para leads inexistentes ou de outra empresa.',
      v_invalid_count;
  END IF;
END;
$$;

-- Cria a chave auxiliar necessária para a FK composta.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint con
    WHERE con.conrelid = 'public.leads'::regclass
      AND con.contype = 'u'
      AND con.conkey = ARRAY[
        (
          SELECT attnum
          FROM pg_catalog.pg_attribute
          WHERE attrelid = 'public.leads'::regclass
            AND attname = 'id'
        ),
        (
          SELECT attnum
          FROM pg_catalog.pg_attribute
          WHERE attrelid = 'public.leads'::regclass
            AND attname = 'empresa_id'
        )
      ]::smallint[]
  ) THEN
    ALTER TABLE public.leads
      ADD CONSTRAINT leads_id_empresa_unique
      UNIQUE (id, empresa_id);
  END IF;
END;
$$;

-- Substitui a FK simples pela referência composta por empresa.
ALTER TABLE public.marketing_lead_events
  DROP CONSTRAINT IF EXISTS marketing_lead_events_crm_lead_fk;

ALTER TABLE public.marketing_lead_events
  ADD CONSTRAINT marketing_lead_events_crm_lead_fk
  FOREIGN KEY (crm_lead_id, empresa_id)
  REFERENCES public.leads (id, empresa_id)
  ON DELETE SET NULL (crm_lead_id);

-- Acesso autorizado às integrações.
DROP POLICY IF EXISTS marketing_integrations_select
  ON public.marketing_integrations;

CREATE POLICY marketing_integrations_select
  ON public.marketing_integrations
  FOR SELECT
  TO authenticated
  USING (
    empresa_id = public.current_empresa_id()
    AND EXISTS (
      SELECT 1
      FROM public.usuarios u
      WHERE u.auth_user_id = auth.uid()
        AND u.empresa_id = public.current_empresa_id()
        AND u.ativo = true
        AND u.account_status = 'active'
    )
    AND (
      EXISTS (
        SELECT 1
        FROM public.user_roles ur
        JOIN public.roles r
          ON r.id = ur.role_id
        WHERE ur.user_id = auth.uid()
          AND r.is_active = true
          AND upper(r.code) = 'ADMIN'
          AND (
            ur.empresa_id IS NULL
            OR ur.empresa_id = public.current_empresa_id()
          )
      )
      OR EXISTS (
        SELECT 1
        FROM public.user_roles ur
        JOIN public.roles r
          ON r.id = ur.role_id
        JOIN public.role_permissions rp
          ON rp.role_id = ur.role_id
        JOIN public.permissions p
          ON p.id = rp.permission_id
        WHERE ur.user_id = auth.uid()
          AND r.is_active = true
          AND p.is_active = true
          AND p.code = 'marketing.platforms.view'
          AND (
            ur.empresa_id IS NULL
            OR ur.empresa_id = public.current_empresa_id()
          )
      )
    )
  );

-- Acesso autorizado às páginas.
DROP POLICY IF EXISTS marketing_pages_select
  ON public.marketing_pages;

CREATE POLICY marketing_pages_select
  ON public.marketing_pages
  FOR SELECT
  TO authenticated
  USING (
    empresa_id = public.current_empresa_id()
    AND EXISTS (
      SELECT 1
      FROM public.usuarios u
      WHERE u.auth_user_id = auth.uid()
        AND u.empresa_id = public.current_empresa_id()
        AND u.ativo = true
        AND u.account_status = 'active'
    )
    AND (
      EXISTS (
        SELECT 1
        FROM public.user_roles ur
        JOIN public.roles r
          ON r.id = ur.role_id
        WHERE ur.user_id = auth.uid()
          AND r.is_active = true
          AND upper(r.code) = 'ADMIN'
          AND (
            ur.empresa_id IS NULL
            OR ur.empresa_id = public.current_empresa_id()
          )
      )
      OR EXISTS (
        SELECT 1
        FROM public.user_roles ur
        JOIN public.roles r
          ON r.id = ur.role_id
        JOIN public.role_permissions rp
          ON rp.role_id = ur.role_id
        JOIN public.permissions p
          ON p.id = rp.permission_id
        WHERE ur.user_id = auth.uid()
          AND r.is_active = true
          AND p.is_active = true
          AND p.code = 'marketing.platforms.view'
          AND (
            ur.empresa_id IS NULL
            OR ur.empresa_id = public.current_empresa_id()
          )
      )
    )
  );

-- Acesso autorizado aos formulários.
DROP POLICY IF EXISTS marketing_forms_select
  ON public.marketing_forms;

CREATE POLICY marketing_forms_select
  ON public.marketing_forms
  FOR SELECT
  TO authenticated
  USING (
    empresa_id = public.current_empresa_id()
    AND EXISTS (
      SELECT 1
      FROM public.usuarios u
      WHERE u.auth_user_id = auth.uid()
        AND u.empresa_id = public.current_empresa_id()
        AND u.ativo = true
        AND u.account_status = 'active'
    )
    AND (
      EXISTS (
        SELECT 1
        FROM public.user_roles ur
        JOIN public.roles r
          ON r.id = ur.role_id
        WHERE ur.user_id = auth.uid()
          AND r.is_active = true
          AND upper(r.code) = 'ADMIN'
          AND (
            ur.empresa_id IS NULL
            OR ur.empresa_id = public.current_empresa_id()
          )
      )
      OR EXISTS (
        SELECT 1
        FROM public.user_roles ur
        JOIN public.roles r
          ON r.id = ur.role_id
        JOIN public.role_permissions rp
          ON rp.role_id = ur.role_id
        JOIN public.permissions p
          ON p.id = rp.permission_id
        WHERE ur.user_id = auth.uid()
          AND r.is_active = true
          AND p.is_active = true
          AND p.code = 'marketing.platforms.view'
          AND (
            ur.empresa_id IS NULL
            OR ur.empresa_id = public.current_empresa_id()
          )
      )
    )
  );

-- Acesso autorizado aos eventos de lead.
DROP POLICY IF EXISTS marketing_lead_events_select
  ON public.marketing_lead_events;

CREATE POLICY marketing_lead_events_select
  ON public.marketing_lead_events
  FOR SELECT
  TO authenticated
  USING (
    empresa_id = public.current_empresa_id()
    AND EXISTS (
      SELECT 1
      FROM public.usuarios u
      WHERE u.auth_user_id = auth.uid()
        AND u.empresa_id = public.current_empresa_id()
        AND u.ativo = true
        AND u.account_status = 'active'
    )
    AND (
      EXISTS (
        SELECT 1
        FROM public.user_roles ur
        JOIN public.roles r
          ON r.id = ur.role_id
        WHERE ur.user_id = auth.uid()
          AND r.is_active = true
          AND upper(r.code) = 'ADMIN'
          AND (
            ur.empresa_id IS NULL
            OR ur.empresa_id = public.current_empresa_id()
          )
      )
      OR EXISTS (
        SELECT 1
        FROM public.user_roles ur
        JOIN public.roles r
          ON r.id = ur.role_id
        JOIN public.role_permissions rp
          ON rp.role_id = ur.role_id
        JOIN public.permissions p
          ON p.id = rp.permission_id
        WHERE ur.user_id = auth.uid()
          AND r.is_active = true
          AND p.is_active = true
          AND p.code = 'marketing.leads.view'
          AND (
            ur.empresa_id IS NULL
            OR ur.empresa_id = public.current_empresa_id()
          )
      )
    )
  );

COMMIT;
