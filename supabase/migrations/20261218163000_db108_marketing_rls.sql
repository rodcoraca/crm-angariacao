-- DB-108: RLS e isolamento multiempresa do OSFlow Marketing.
-- Aplica apenas leitura autenticada ao tenant atual.
-- Mutacoes diretas por authenticated nao sao permitidas nesta entrega.
-- service_role mantem acesso operacional para funcoes backend.

BEGIN;

ALTER TABLE public.marketing_integrations
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.marketing_integrations
  FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS marketing_integrations_select
  ON public.marketing_integrations;

CREATE POLICY marketing_integrations_select
  ON public.marketing_integrations
  FOR SELECT
  TO authenticated
  USING (
    empresa_id = public.current_empresa_id()
  );

REVOKE ALL ON TABLE public.marketing_integrations
  FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE public.marketing_integrations
  TO authenticated;

GRANT ALL ON TABLE public.marketing_integrations
  TO service_role;


ALTER TABLE public.marketing_pages
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.marketing_pages
  FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS marketing_pages_select
  ON public.marketing_pages;

CREATE POLICY marketing_pages_select
  ON public.marketing_pages
  FOR SELECT
  TO authenticated
  USING (
    empresa_id = public.current_empresa_id()
  );

REVOKE ALL ON TABLE public.marketing_pages
  FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE public.marketing_pages
  TO authenticated;

GRANT ALL ON TABLE public.marketing_pages
  TO service_role;


ALTER TABLE public.marketing_forms
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.marketing_forms
  FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS marketing_forms_select
  ON public.marketing_forms;

CREATE POLICY marketing_forms_select
  ON public.marketing_forms
  FOR SELECT
  TO authenticated
  USING (
    empresa_id = public.current_empresa_id()
  );

REVOKE ALL ON TABLE public.marketing_forms
  FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE public.marketing_forms
  TO authenticated;

GRANT ALL ON TABLE public.marketing_forms
  TO service_role;


ALTER TABLE public.marketing_lead_events
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.marketing_lead_events
  FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS marketing_lead_events_select
  ON public.marketing_lead_events;

CREATE POLICY marketing_lead_events_select
  ON public.marketing_lead_events
  FOR SELECT
  TO authenticated
  USING (
    empresa_id = public.current_empresa_id()
  );

REVOKE ALL ON TABLE public.marketing_lead_events
  FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE public.marketing_lead_events
  TO authenticated;

GRANT ALL ON TABLE public.marketing_lead_events
  TO service_role;

COMMIT;
