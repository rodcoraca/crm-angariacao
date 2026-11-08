-- ============================================================
-- DB-103
-- Provider Availability Scheduler
--
-- Coordenação global do processamento:
-- Imovirtual -> CustoJusto -> OLX
--
-- Janela operacional: 01:00 - 06:00 Europe/Lisbon
-- Lotes: 50 anúncios (controlados pela Edge Function)
-- ============================================================


-- ============================================================
-- 1. Estado global do scheduler
-- ============================================================

CREATE TABLE IF NOT EXISTS public.provider_availability_scheduler_state (
    id boolean PRIMARY KEY DEFAULT true,

    lease_owner uuid NULL,
    heartbeat_at timestamptz NULL,
    lease_expires_at timestamptz NULL,

    last_cycle_completed_on date NULL,
    last_cycle_completed_at timestamptz NULL,

    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT provider_availability_scheduler_singleton
        CHECK (id = true)
);

COMMENT ON TABLE public.provider_availability_scheduler_state IS
    'Estado global, lease e controlo diário do scheduler de disponibilidade.';


-- Apenas um registo global.
INSERT INTO public.provider_availability_scheduler_state (id)
VALUES (true)
ON CONFLICT (id) DO NOTHING;


-- ============================================================
-- 2. Segurança
-- ============================================================

ALTER TABLE public.provider_availability_scheduler_state
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.provider_availability_scheduler_state
FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.provider_availability_scheduler_state
TO service_role;


-- ============================================================
-- 3. Claim do scheduler
-- ============================================================

CREATE OR REPLACE FUNCTION public.claim_provider_availability_scheduler(
    p_owner uuid,
    p_lease_until timestamptz
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_now timestamptz := clock_timestamp();
    v_local_time time;
    v_local_date date;
    v_state public.provider_availability_scheduler_state%ROWTYPE;
    v_progress public.provider_availability_progress%ROWTYPE;
BEGIN
    IF p_owner IS NULL OR p_lease_until IS NULL
       OR p_lease_until <= v_now THEN
        RAISE EXCEPTION 'invalid_scheduler_lease';
    END IF;

    v_local_time := v_now AT TIME ZONE 'Europe/Lisbon';
    v_local_date := v_now AT TIME ZONE 'Europe/Lisbon';

    SELECT *
    INTO v_state
    FROM public.provider_availability_scheduler_state
    WHERE id = true
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'scheduler_state_not_found';
    END IF;

    -- Janela diária: 01:00 inclusive até 06:00 exclusive.
    IF v_local_time < TIME '01:00'
       OR v_local_time >= TIME '06:00' THEN
        RETURN jsonb_build_object(
            'acquired', false,
            'reason', 'outside_execution_window'
        );
    END IF;

    -- Não iniciar outro ciclo no mesmo dia.
    IF v_state.last_cycle_completed_on = v_local_date THEN
        RETURN jsonb_build_object(
            'acquired', false,
            'reason', 'cycle_already_completed_today'
        );
    END IF;

    -- Impedir execução simultânea.
    IF v_state.lease_owner IS NOT NULL
       AND v_state.lease_expires_at > v_now THEN
        RETURN jsonb_build_object(
            'acquired', false,
            'reason', 'scheduler_already_running'
        );
    END IF;

    -- Escolher sempre o primeiro provider pendente ou em execução.
    SELECT *
    INTO v_progress
    FROM public.provider_availability_progress
    WHERE status IN ('pending', 'running')
    ORDER BY
        CASE provider
            WHEN 'imovirtual' THEN 1
            WHEN 'custojusto' THEN 2
            WHEN 'olx' THEN 3
            ELSE 4
        END
    LIMIT 1
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'acquired', false,
            'reason', 'no_pending_provider'
        );
    END IF;

    UPDATE public.provider_availability_scheduler_state
    SET
        lease_owner = p_owner,
        heartbeat_at = v_now,
        lease_expires_at = p_lease_until,
        updated_at = v_now
    WHERE id = true;

    UPDATE public.provider_availability_progress
    SET
        status = 'running',
        updated_at = v_now
    WHERE provider = v_progress.provider;

    RETURN jsonb_build_object(
        'acquired', true,
        'owner', p_owner,
        'provider', v_progress.provider,
        'cursor_id', v_progress.cursor_id,
        'cycle_id', v_progress.cycle_id,
        'lease_expires_at', p_lease_until
    );
END;
$$;


-- ============================================================
-- 4. Heartbeat
-- ============================================================

CREATE OR REPLACE FUNCTION public.heartbeat_provider_availability_scheduler(
    p_owner uuid,
    p_lease_until timestamptz
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_now timestamptz := clock_timestamp();
BEGIN
    IF p_owner IS NULL OR p_lease_until IS NULL
       OR p_lease_until <= v_now THEN
        RETURN false;
    END IF;

    UPDATE public.provider_availability_scheduler_state
    SET
        heartbeat_at = v_now,
        lease_expires_at = p_lease_until,
        updated_at = v_now
    WHERE id = true
      AND lease_owner = p_owner
      AND lease_expires_at > v_now;

    RETURN FOUND;
END;
$$;


-- ============================================================
-- 5. Atualização do progresso
-- ============================================================

CREATE OR REPLACE FUNCTION public.advance_provider_availability_scheduler(
    p_owner uuid,
    p_provider text,
    p_cycle_id uuid,
    p_next_cursor uuid,
    p_provider_completed boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_now timestamptz := clock_timestamp();
    v_local_date date;
    v_progress public.provider_availability_progress%ROWTYPE;
    v_all_completed boolean;
    v_new_cycle_id uuid;
BEGIN
    IF p_provider IS NULL
       OR p_provider NOT IN ('imovirtual', 'custojusto', 'olx')
       OR p_cycle_id IS NULL
       OR p_provider_completed IS NULL THEN
        RAISE EXCEPTION 'invalid_scheduler_progress';
    END IF;

    -- Um lote incompleto deve possuir cursor.
    IF p_provider_completed AND p_next_cursor IS NOT NULL THEN
        RAISE EXCEPTION 'completed_provider_must_not_have_cursor';
    END IF;

    IF NOT p_provider_completed AND p_next_cursor IS NULL THEN
        RAISE EXCEPTION 'incomplete_provider_requires_cursor';
    END IF;

    -- Validar e bloquear a execução global.
    PERFORM 1
    FROM public.provider_availability_scheduler_state
    WHERE id = true
      AND lease_owner = p_owner
      AND lease_expires_at > v_now
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'scheduler_lease_lost';
    END IF;

    SELECT *
    INTO v_progress
    FROM public.provider_availability_progress
    WHERE provider = p_provider
    FOR UPDATE;

    IF NOT FOUND
       OR v_progress.cycle_id <> p_cycle_id
       OR v_progress.status <> 'running' THEN
        RAISE EXCEPTION 'provider_progress_conflict';
    END IF;

    UPDATE public.provider_availability_progress
    SET
        cursor_id = CASE
            WHEN p_provider_completed THEN NULL
            ELSE p_next_cursor
        END,
        status = CASE
            WHEN p_provider_completed THEN 'completed'
            ELSE 'running'
        END,
        completed_at = CASE
            WHEN p_provider_completed THEN v_now
            ELSE NULL
        END,
        updated_at = v_now
    WHERE provider = p_provider;

    SELECT NOT EXISTS (
        SELECT 1
        FROM public.provider_availability_progress
        WHERE cycle_id = p_cycle_id
          AND status <> 'completed'
    )
    INTO v_all_completed;

    IF v_all_completed THEN
        v_local_date := v_now AT TIME ZONE 'Europe/Lisbon';
        v_new_cycle_id := gen_random_uuid();

        -- Reiniciar os três providers atomicamente.
        UPDATE public.provider_availability_progress
        SET
            cursor_id = NULL,
            cycle_id = v_new_cycle_id,
            status = 'pending',
            cycle_started_at = v_now,
            completed_at = NULL,
            updated_at = v_now;

        UPDATE public.provider_availability_scheduler_state
        SET
            last_cycle_completed_on = v_local_date,
            last_cycle_completed_at = v_now,
            lease_owner = NULL,
            heartbeat_at = NULL,
            lease_expires_at = NULL,
            updated_at = v_now
        WHERE id = true;

        RETURN jsonb_build_object(
            'success', true,
            'provider_completed', true,
            'cycle_completed', true,
            'next_cycle_id', v_new_cycle_id
        );
    END IF;

    -- Libertar o scheduler para a próxima invocação.
    UPDATE public.provider_availability_scheduler_state
    SET
        lease_owner = NULL,
        heartbeat_at = NULL,
        lease_expires_at = NULL,
        updated_at = v_now
    WHERE id = true;

    RETURN jsonb_build_object(
        'success', true,
        'provider_completed', p_provider_completed,
        'cycle_completed', false
    );
END;
$$;


-- ============================================================
-- 6. Libertação em caso de erro
-- ============================================================

CREATE OR REPLACE FUNCTION public.release_provider_availability_scheduler(
    p_owner uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_now timestamptz := clock_timestamp();
BEGIN
    UPDATE public.provider_availability_scheduler_state
    SET
        lease_owner = NULL,
        heartbeat_at = NULL,
        lease_expires_at = NULL,
        updated_at = v_now
    WHERE id = true
      AND lease_owner = p_owner;

    RETURN FOUND;
END;
$$;


-- ============================================================
-- 7. Permissões das RPCs
-- ============================================================

REVOKE ALL ON FUNCTION
    public.claim_provider_availability_scheduler(uuid, timestamptz)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
    public.heartbeat_provider_availability_scheduler(uuid, timestamptz)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
    public.advance_provider_availability_scheduler(uuid, text, uuid, uuid, boolean)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
    public.release_provider_availability_scheduler(uuid)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
    public.claim_provider_availability_scheduler(uuid, timestamptz)
TO service_role;

GRANT EXECUTE ON FUNCTION
    public.heartbeat_provider_availability_scheduler(uuid, timestamptz)
TO service_role;

GRANT EXECUTE ON FUNCTION
    public.advance_provider_availability_scheduler(uuid, text, uuid, uuid, boolean)
TO service_role;

GRANT EXECUTE ON FUNCTION
    public.release_provider_availability_scheduler(uuid)
TO service_role;