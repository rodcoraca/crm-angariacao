-- DB-111: alertas persistentes de atribuicao de leads.
-- Reutiliza lead_lembretes e cria operacoes transacionais para transferir e visualizar.

BEGIN;

ALTER TABLE public.lead_lembretes
  ADD COLUMN IF NOT EXISTS tipo text NOT NULL DEFAULT 'lembrete',
  ADD COLUMN IF NOT EXISTS visualizado_at timestamptz,
  ADD COLUMN IF NOT EXISTS visualizado_por uuid;

ALTER TABLE public.lead_lembretes
  DROP CONSTRAINT IF EXISTS lead_lembretes_tipo_check;

ALTER TABLE public.lead_lembretes
  ADD CONSTRAINT lead_lembretes_tipo_check
  CHECK (tipo IN ('lembrete', 'atribuicao_lead'));

ALTER TABLE public.lead_lembretes
  DROP CONSTRAINT IF EXISTS lead_lembretes_visualizado_por_fk;

ALTER TABLE public.lead_lembretes
  ADD CONSTRAINT lead_lembretes_visualizado_por_fk
  FOREIGN KEY (visualizado_por)
  REFERENCES public.usuarios(id)
  ON DELETE SET NULL;

UPDATE public.lead_lembretes
SET tipo = 'lembrete'
WHERE tipo IS NULL;

DROP INDEX IF EXISTS public.idx_lead_lembretes_unico_ativo;
DROP INDEX IF EXISTS public.idx_lead_lembretes_unico_ativo_por_utilizador;

CREATE UNIQUE INDEX IF NOT EXISTS idx_lead_lembretes_unico_lembrete_ativo
  ON public.lead_lembretes (lead_id, criado_por)
  WHERE tipo = 'lembrete'
    AND estado = 'ativo'
    AND criado_por IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_lead_lembretes_unico_alerta_ativo
  ON public.lead_lembretes (lead_id, criado_por)
  WHERE tipo = 'atribuicao_lead'
    AND estado = 'ativo'
    AND criado_por IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_lead_lembretes_tipo_owner_active
  ON public.lead_lembretes (empresa_id, criado_por, tipo, estado, data_lembrete, hora_lembrete);


CREATE OR REPLACE FUNCTION public.transfer_lead_assignment(
  p_lead_id uuid,
  p_novo_agente_id uuid,
  p_origem text DEFAULT 'FichaLead'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor public.usuarios%ROWTYPE;
  v_lead public.leads%ROWTYPE;
  v_novo_agente public.usuarios%ROWTYPE;
  v_old_agente_id uuid;
  v_alert_id uuid;
  v_is_manager boolean;
  v_now timestamptz := pg_catalog.now();
  v_origem text := 'FichaLead';
BEGIN
  IF p_lead_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('status', 'error', 'code', 'lead_required');
  END IF;

  IF p_novo_agente_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('status', 'error', 'code', 'responsavel_required');
  END IF;

  IF p_origem IS NOT NULL AND pg_catalog.length(pg_catalog.btrim(p_origem)) > 0 THEN
    v_origem := pg_catalog.btrim(p_origem);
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

  SELECT l.*
  INTO v_lead
  FROM public.leads l
  WHERE l.id = p_lead_id
    AND l.empresa_id = v_actor.empresa_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object('status', 'error', 'code', 'lead_not_found');
  END IF;

  v_old_agente_id := v_lead.agente_id;

  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r
      ON r.id = ur.role_id
    WHERE ur.user_id = auth.uid()
      AND r.is_active = true
      AND (
        ur.empresa_id IS NULL
        OR ur.empresa_id = v_actor.empresa_id
      )
      AND upper(r.code) IN ('ADMIN', 'ADMINISTRADOR', 'DIRETOR COMERCIAL', 'DIRETOR_COMERCIAL')
  )
  INTO v_is_manager;

  IF NOT v_is_manager
     AND v_old_agente_id IS DISTINCT FROM v_actor.id THEN
    RETURN pg_catalog.jsonb_build_object('status', 'error', 'code', 'permission_denied');
  END IF;

  SELECT u.*
  INTO v_novo_agente
  FROM public.usuarios u
  WHERE u.id = p_novo_agente_id
    AND u.empresa_id = v_actor.empresa_id
    AND u.ativo = true
    AND u.account_status = 'active';

  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object('status', 'error', 'code', 'responsavel_invalido');
  END IF;

  IF v_old_agente_id IS NOT DISTINCT FROM p_novo_agente_id THEN
    RETURN pg_catalog.jsonb_build_object(
      'status', 'unchanged',
      'lead_id', v_lead.id,
      'agente_id', v_old_agente_id
    );
  END IF;

  UPDATE public.leads
  SET agente_id = p_novo_agente_id,
      updated_at = v_now
  WHERE id = v_lead.id
    AND empresa_id = v_actor.empresa_id;

  UPDATE public.lead_lembretes
  SET estado = 'concluido',
      concluido_at = v_now,
      concluido_por = v_actor.id
  WHERE lead_id = v_lead.id
    AND empresa_id = v_actor.empresa_id
    AND tipo = 'atribuicao_lead'
    AND estado = 'ativo';

  INSERT INTO public.lead_lembretes (
    lead_id,
    empresa_id,
    criado_por,
    data_lembrete,
    hora_lembrete,
    estado,
    tipo,
    criado_at,
    visualizado_at,
    visualizado_por
  )
  VALUES (
    v_lead.id,
    v_actor.empresa_id,
    v_novo_agente.id,
    v_now::date,
    v_now::time,
    'ativo',
    'atribuicao_lead',
    v_now,
    NULL,
    NULL
  )
  RETURNING id INTO v_alert_id;

  INSERT INTO public.audit_logs (
    user_id,
    empresa_id,
    modulo,
    entidade,
    entidade_id,
    event_type,
    status,
    metadata,
    created_at
  )
  VALUES (
    v_actor.id::text,
    v_actor.empresa_id,
    'leads',
    'leads',
    v_lead.id::text,
    'lead.transfer',
    'success',
    pg_catalog.jsonb_build_object(
      'action', 'transferir_responsavel_lead',
      'mutation', 'lead_transfer',
      'origem', v_origem,
      'lead', v_lead.id,
      'responsavelAnterior', v_old_agente_id,
      'novoResponsavel', p_novo_agente_id,
      'utilizadorExecutor', v_actor.id,
      'empresa', v_actor.empresa_id,
      'alertId', v_alert_id
    ),
    v_now
  );

  RETURN pg_catalog.jsonb_build_object(
    'status', 'transferred',
    'lead_id', v_lead.id,
    'responsavelAnterior', v_old_agente_id,
    'novoResponsavel', p_novo_agente_id,
    'alert_id', v_alert_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.transfer_lead_assignment(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transfer_lead_assignment(uuid, uuid, text) TO authenticated;


CREATE OR REPLACE FUNCTION public.mark_lead_assignment_alert_viewed(
  p_lead_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor public.usuarios%ROWTYPE;
  v_alert public.lead_lembretes%ROWTYPE;
  v_now timestamptz := pg_catalog.now();
BEGIN
  IF p_lead_id IS NULL THEN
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

  IF NOT EXISTS (
    SELECT 1
    FROM public.leads l
    WHERE l.id = p_lead_id
      AND l.empresa_id = v_actor.empresa_id
  ) THEN
    RETURN pg_catalog.jsonb_build_object('status', 'error', 'code', 'lead_not_found');
  END IF;

  SELECT ll.*
  INTO v_alert
  FROM public.lead_lembretes ll
  WHERE ll.lead_id = p_lead_id
    AND ll.empresa_id = v_actor.empresa_id
    AND ll.criado_por = v_actor.id
    AND ll.tipo = 'atribuicao_lead'
    AND ll.estado = 'ativo'
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object(
      'status', 'already_viewed',
      'lead_id', p_lead_id
    );
  END IF;

  UPDATE public.lead_lembretes
  SET estado = 'concluido',
      visualizado_at = v_now,
      visualizado_por = v_actor.id,
      concluido_at = v_now,
      concluido_por = v_actor.id
  WHERE id = v_alert.id;

  INSERT INTO public.audit_logs (
    user_id,
    empresa_id,
    modulo,
    entidade,
    entidade_id,
    event_type,
    status,
    metadata,
    created_at
  )
  VALUES (
    v_actor.id::text,
    v_actor.empresa_id,
    'lead_lembretes',
    'lead_lembretes',
    v_alert.id::text,
    'lead.alert.viewed',
    'success',
    pg_catalog.jsonb_build_object(
      'action', 'lead.alert.viewed',
      'leadId', p_lead_id,
      'alertId', v_alert.id,
      'visualizadoPor', v_actor.id,
      'empresaId', v_actor.empresa_id
    ),
    v_now
  );

  RETURN pg_catalog.jsonb_build_object(
    'status', 'viewed',
    'lead_id', p_lead_id,
    'alert_id', v_alert.id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.mark_lead_assignment_alert_viewed(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_lead_assignment_alert_viewed(uuid) TO authenticated;

COMMIT;
