-- DB-105: histórico de alterações de preço no catálogo global do Radar.
-- Regista apenas alterações entre dois preços conhecidos; sincronizações sem
-- alteração não geram eventos e preços inicialmente desconhecidos não contam
-- como descidas/subidas.

BEGIN;

CREATE TABLE IF NOT EXISTS public.provider_lead_price_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_lead_id UUID NOT NULL
    REFERENCES public.provider_leads (id) ON DELETE CASCADE,
  old_price NUMERIC NOT NULL,
  new_price NUMERIC NOT NULL,
  observed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT provider_lead_price_history_prices_differ
    CHECK (old_price IS DISTINCT FROM new_price)
);

CREATE INDEX IF NOT EXISTS idx_provider_lead_price_history_listing_observed
  ON public.provider_lead_price_history (provider_lead_id, observed_at DESC);

ALTER TABLE public.provider_lead_price_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS provider_lead_price_history_select_tenant
  ON public.provider_lead_price_history;

CREATE POLICY provider_lead_price_history_select_tenant
  ON public.provider_lead_price_history
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.empresa_provider_listings epl
      INNER JOIN public.usuarios u
        ON u.empresa_id = epl.empresa_id
      WHERE epl.provider_lead_id = provider_lead_price_history.provider_lead_id
        AND u.auth_user_id = auth.uid()
        AND u.ativo = true
    )
  );

REVOKE ALL ON public.provider_lead_price_history FROM anon;
REVOKE ALL ON public.provider_lead_price_history FROM authenticated;
GRANT SELECT ON public.provider_lead_price_history TO authenticated;

CREATE OR REPLACE FUNCTION public.capture_provider_lead_price_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF OLD.price IS NOT NULL
     AND NEW.price IS NOT NULL
     AND OLD.price IS DISTINCT FROM NEW.price THEN
    INSERT INTO public.provider_lead_price_history (
      provider_lead_id,
      old_price,
      new_price,
      observed_at
    ) VALUES (
      NEW.id,
      OLD.price,
      NEW.price,
      now()
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_provider_lead_price_history
  ON public.provider_leads;

CREATE TRIGGER trg_provider_lead_price_history
  AFTER UPDATE OF price ON public.provider_leads
  FOR EACH ROW
  EXECUTE FUNCTION public.capture_provider_lead_price_change();

REVOKE ALL ON FUNCTION public.capture_provider_lead_price_change() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.capture_provider_lead_price_change() FROM anon;
REVOKE ALL ON FUNCTION public.capture_provider_lead_price_change() FROM authenticated;

COMMENT ON TABLE public.provider_lead_price_history IS
  'Histórico de alterações de preço observadas no catálogo global de anúncios do Radar.';
COMMENT ON COLUMN public.provider_lead_price_history.old_price IS
  'Preço anterior conhecido no catálogo.';
COMMENT ON COLUMN public.provider_lead_price_history.new_price IS
  'Novo preço observado durante a sincronização.';

COMMIT;
