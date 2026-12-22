-- DB-120: campos opcionais de interesse imobiliario no Cadastro.
-- Usa a assinatura DB-118 existente (9 parametros); nao cria sobrecarga RPC
-- e nao modifica nenhum mecanismo externo de utilizadores.

BEGIN;

ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS imovel_interesse text,
  ADD COLUMN IF NOT EXISTS referencia_imovel text,
  ADD COLUMN IF NOT EXISTS tipo_cliente text;

ALTER TABLE public.leads
  DROP CONSTRAINT IF EXISTS leads_tipo_cliente_check;

ALTER TABLE public.leads
  ADD CONSTRAINT leads_tipo_cliente_check
  CHECK (tipo_cliente IS NULL OR tipo_cliente IN ('comprador', 'vendedor'));

CREATE OR REPLACE FUNCTION public.create_lead_with_initial_assignment(
  p_nome text,
  p_telefone text,
  p_telefone_nao_disponivel boolean,
  p_tipo text,
  p_origem text,
  p_observacoes text,
  p_status text,
  p_responsavel_id uuid,
  p_audit_details jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor public.usuarios%ROWTYPE;
  v_responsavel public.usuarios%ROWTYPE;
  v_existing_lead public.leads%ROWTYPE;
  v_lead public.leads%ROWTYPE;
  v_alert_id uuid;
  v_now timestamptz := pg_catalog.now();
  v_responsavel_id uuid;
  v_audit_details jsonb := coalesce(p_audit_details, '{}'::jsonb);
  v_dados_cadastro jsonb := coalesce(v_audit_details -> 'payload', '{}'::jsonb);
  v_can_create_for_other boolean := false;
BEGIN
  IF p_nome IS NULL OR pg_catalog.btrim(p_nome) = '' THEN
    RETURN pg_catalog.jsonb_build_object('status', 'error', 'code', 'lead_required');
  END IF;

  SELECT u.*
  INTO v_actor
  FROM public.usuarios u
  WHERE u.auth_user_id = auth.uid()
    AND u.ativo = true
    AND u.account_status = 'active';

  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object('status', 'error', 'code', 'unauthorized');
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = auth.uid()
      AND r.is_active = true
      AND (ur.empresa_id IS NULL OR ur.empresa_id = v_actor.empresa_id)
      AND upper(r.code) IN ('ADMIN', 'ADMINISTRADOR', 'DIRETOR COMERCIAL', 'DIRETOR_COMERCIAL')
  ) INTO v_can_create_for_other;

  v_responsavel_id := p_responsavel_id;

  IF v_responsavel_id IS NOT NULL THEN
    SELECT u.*
    INTO v_responsavel
    FROM public.usuarios u
    WHERE u.id = v_responsavel_id
      AND u.empresa_id = v_actor.empresa_id
      AND u.ativo = true
      AND u.account_status = 'active';

    IF NOT FOUND THEN
      RETURN pg_catalog.jsonb_build_object('status', 'error', 'code', 'responsavel_invalido');
    END IF;

    IF v_responsavel_id IS DISTINCT FROM v_actor.id
       AND NOT v_can_create_for_other THEN
      RETURN pg_catalog.jsonb_build_object('status', 'error', 'code', 'permission_denied');
    END IF;
  ELSE
    v_responsavel_id := NULL;
  END IF;

  IF p_telefone IS NOT NULL AND pg_catalog.btrim(p_telefone) <> '' THEN
    PERFORM pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtext(v_actor.empresa_id::text || ':' || pg_catalog.btrim(p_telefone))
    );

    SELECT l.*
    INTO v_existing_lead
    FROM public.leads l
    WHERE l.empresa_id = v_actor.empresa_id
      AND l.telefone = p_telefone
    LIMIT 1;

    IF FOUND THEN
      RETURN pg_catalog.jsonb_build_object('status', 'duplicate', 'lead_id', v_existing_lead.id);
    END IF;
  END IF;

  INSERT INTO public.leads (
    nome, telefone, telefone_nao_disponivel, tipo, origem, observacoes,
    status, agente_id, empresa_id, imovel_interesse, referencia_imovel, tipo_cliente,
    created_at, updated_at
  )
  VALUES (
    pg_catalog.btrim(p_nome),
    NULLIF(pg_catalog.btrim(p_telefone), ''),
    coalesce(p_telefone_nao_disponivel, false),
    p_tipo,
    p_origem,
    p_observacoes,
    coalesce(p_status, 'novo'),
    v_responsavel_id,
    v_actor.empresa_id,
    NULLIF(pg_catalog.btrim(v_dados_cadastro ->> 'imovel_interesse'), ''),
    NULLIF(pg_catalog.btrim(v_dados_cadastro ->> 'referencia_imovel'), ''),
    NULLIF(pg_catalog.btrim(v_dados_cadastro ->> 'tipo_cliente'), ''),
    v_now,
    v_now
  )
  RETURNING * INTO v_lead;

  INSERT INTO public.audit_logs (
    user_id, empresa_id, modulo, entidade, entidade_id,
    event_type, status, metadata, created_at
  )
  VALUES (
    v_actor.id::text,
    v_actor.empresa_id,
    'leads',
    'leads',
    v_lead.id::text,
    'create',
    'success',
    pg_catalog.jsonb_strip_nulls(
      pg_catalog.jsonb_build_object(
        'action', 'criar_lead',
        'mutation', 'lead_create',
        'payload', pg_catalog.jsonb_build_object(
          'tipo', p_tipo,
          'origem', p_origem,
          'agente_id', v_responsavel_id,
          'imovel_interesse', NULLIF(pg_catalog.btrim(v_dados_cadastro ->> 'imovel_interesse'), ''),
          'referencia_imovel', NULLIF(pg_catalog.btrim(v_dados_cadastro ->> 'referencia_imovel'), ''),
          'tipo_cliente', NULLIF(pg_catalog.btrim(v_dados_cadastro ->> 'tipo_cliente'), '')
        ),
        'executorId', v_actor.id,
        'auditDetails', v_audit_details
      )
    ),
    v_now
  );

  IF v_responsavel_id IS NOT NULL
     AND v_responsavel_id IS DISTINCT FROM v_actor.id THEN
    INSERT INTO public.lead_lembretes (
      lead_id, empresa_id, criado_por, data_lembrete, hora_lembrete,
      estado, tipo, criado_at, visualizado_at, visualizado_por
    )
    VALUES (
      v_lead.id, v_actor.empresa_id, v_responsavel_id,
      v_now::date, v_now::time, 'ativo', 'atribuicao_lead',
      v_now, NULL, NULL
    )
    RETURNING id INTO v_alert_id;

    INSERT INTO public.audit_logs (
      user_id, empresa_id, modulo, entidade, entidade_id,
      event_type, status, metadata, created_at
    )
    VALUES (
      v_actor.id::text,
      v_actor.empresa_id,
      'lead_lembretes',
      'lead_lembretes',
      v_alert_id::text,
      'lead.alert.created',
      'success',
      pg_catalog.jsonb_build_object(
        'action', 'lead.alert.created',
        'leadId', v_lead.id,
        'alertId', v_alert_id,
        'responsavelId', v_responsavel_id,
        'executorId', v_actor.id,
        'origem', 'initial_assignment',
        'empresaId', v_actor.empresa_id
      ),
      v_now
    );
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'status', 'registered',
    'lead_id', v_lead.id,
    'responsavel_id', v_responsavel_id,
    'alert_id', v_alert_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_lead_with_initial_assignment(
  text, text, boolean, text, text, text, text, uuid, jsonb
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.create_lead_with_initial_assignment(
  text, text, boolean, text, text, text, text, uuid, jsonb
) TO authenticated;

COMMIT;
