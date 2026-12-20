-- DB-106: Permissoes base do modulo Marketing.
-- Regista as capacidades de consulta existentes nesta etapa e atribui-as apenas ao ADMIN.
-- Não altera RLS nem cria dados de Marketing.

BEGIN;

INSERT INTO public.permissions (
    module,
    action,
    code,
    description,
    is_active
)
VALUES
    ('marketing', 'view', 'marketing.view', 'Permite consultar o módulo Marketing.', true),
    ('marketing.campaigns', 'view', 'marketing.campaigns.view', 'Permite consultar campanhas de Marketing.', true),
    ('marketing.platforms', 'view', 'marketing.platforms.view', 'Permite consultar plataformas de Marketing.', true),
    ('marketing.leads', 'view', 'marketing.leads.view', 'Permite consultar leads de Marketing.', true),
    ('marketing.performance', 'view', 'marketing.performance.view', 'Permite consultar indicadores de Marketing.', true)
ON CONFLICT (code) DO UPDATE
SET
    module = EXCLUDED.module,
    action = EXCLUDED.action,
    description = EXCLUDED.description,
    is_active = true,
    updated_at = now();

INSERT INTO public.role_permissions (
    role_id,
    permission_id
)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p
  ON p.code IN (
    'marketing.view',
    'marketing.campaigns.view',
    'marketing.platforms.view',
    'marketing.leads.view',
    'marketing.performance.view'
  )
WHERE upper(r.code) = 'ADMIN'
  AND r.is_active = true
  AND p.is_active = true
ON CONFLICT DO NOTHING;

DO $$
DECLARE
    v_permission_count integer;
    v_admin_count integer;
    v_admin_permission_count integer;
BEGIN
    SELECT count(*)
    INTO v_permission_count
    FROM public.permissions
    WHERE code IN (
        'marketing.view',
        'marketing.campaigns.view',
        'marketing.platforms.view',
        'marketing.leads.view',
        'marketing.performance.view'
    )
      AND is_active = true;

    IF v_permission_count <> 5 THEN
        RAISE EXCEPTION 'DB-106: permissões Marketing incompletas.';
    END IF;

    SELECT count(*)
    INTO v_admin_count
    FROM public.roles
    WHERE upper(code) = 'ADMIN'
      AND is_active = true;

    IF v_admin_count <> 1 THEN
        RAISE EXCEPTION 'DB-106: esperado exatamente um papel ADMIN ativo.';
    END IF;

    SELECT count(DISTINCT rp.permission_id)
    INTO v_admin_permission_count
    FROM public.role_permissions rp
    JOIN public.roles r
      ON r.id = rp.role_id
    JOIN public.permissions p
      ON p.id = rp.permission_id
    WHERE upper(r.code) = 'ADMIN'
      AND r.is_active = true
      AND p.is_active = true
      AND p.code IN (
        'marketing.view',
        'marketing.campaigns.view',
        'marketing.platforms.view',
        'marketing.leads.view',
        'marketing.performance.view'
      );

    IF v_admin_permission_count <> 5 THEN
        RAISE EXCEPTION 'DB-106: permissões Marketing não estão todas associadas ao papel ADMIN.';
    END IF;
END;
$$;

COMMIT;
