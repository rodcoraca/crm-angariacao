-- DB-102
-- Persistência do progresso dos ciclos de verificação de disponibilidade.
-- Um registo independente por provider.

CREATE TABLE IF NOT EXISTS public.provider_availability_progress (
    provider text PRIMARY KEY,

    cursor_id uuid NULL,

    cycle_id uuid NOT NULL,
    status text NOT NULL DEFAULT 'pending',

    cycle_started_at timestamptz NOT NULL DEFAULT now(),
    completed_at timestamptz NULL,

    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT provider_availability_progress_provider_check
        CHECK (provider IN ('imovirtual', 'custojusto', 'olx')),

    CONSTRAINT provider_availability_progress_status_check
        CHECK (status IN ('pending', 'running', 'completed')),

    CONSTRAINT provider_availability_progress_completed_check
        CHECK (
            (status = 'completed' AND completed_at IS NOT NULL)
            OR
            (status <> 'completed' AND completed_at IS NULL)
        )
);

COMMENT ON TABLE public.provider_availability_progress IS
    'Guarda o progresso independente dos ciclos de verificação de disponibilidade por provider.';

COMMENT ON COLUMN public.provider_availability_progress.cursor_id IS
    'ID do último provider_lead confirmado no processamento. NULL significa início do provider.';

COMMENT ON COLUMN public.provider_availability_progress.cycle_id IS
    'Identificador comum do ciclo de verificação dos providers.';

-- RLS
ALTER TABLE public.provider_availability_progress ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.provider_availability_progress
FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.provider_availability_progress
TO service_role;

-- Inicialização dos três providers no mesmo ciclo.
WITH initial_cycle AS (
    SELECT gen_random_uuid() AS cycle_id
)
INSERT INTO public.provider_availability_progress (
    provider,
    cursor_id,
    cycle_id,
    status,
    cycle_started_at,
    completed_at
)
SELECT
    providers.provider,
    NULL,
    initial_cycle.cycle_id,
    'pending',
    now(),
    NULL
FROM initial_cycle
CROSS JOIN (
    VALUES
        ('imovirtual'),
        ('custojusto'),
        ('olx')
) AS providers(provider)
ON CONFLICT (provider) DO NOTHING;