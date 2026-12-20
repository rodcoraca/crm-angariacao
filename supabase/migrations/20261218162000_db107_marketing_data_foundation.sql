-- DB-107: Fundação de dados do OSFlow Marketing.
-- Cria apenas estrutura persistente para ligações Meta, páginas, formulários
-- e eventos de leads. Não altera RLS, triggers, RBAC, Leads ou integrações existentes.

BEGIN;

CREATE TABLE IF NOT EXISTS public.marketing_integrations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id UUID NOT NULL,
  provider TEXT NOT NULL,
  external_account_id TEXT NOT NULL,
  account_name TEXT,
  status TEXT NOT NULL DEFAULT 'disconnected',
  credential_secret_id UUID,
  connected_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_sync_at TIMESTAMPTZ,
  disconnected_at TIMESTAMPTZ,
  last_error_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT marketing_integrations_empresa_fk
    FOREIGN KEY (empresa_id)
    REFERENCES public.empresas (id)
    ON DELETE RESTRICT,

  CONSTRAINT marketing_integrations_id_empresa_unique
    UNIQUE (id, empresa_id),

  CONSTRAINT marketing_integrations_empresa_provider_account_unique
    UNIQUE (empresa_id, provider, external_account_id),

  CONSTRAINT marketing_integrations_provider_not_empty
    CHECK (char_length(trim(provider)) > 0),

  CONSTRAINT marketing_integrations_external_account_not_empty
    CHECK (char_length(trim(external_account_id)) > 0),

  CONSTRAINT marketing_integrations_status_check
    CHECK (status IN ('connected', 'suspended', 'expired', 'revoked', 'disconnected', 'error'))
);

CREATE INDEX IF NOT EXISTS idx_marketing_integrations_empresa_status
  ON public.marketing_integrations (empresa_id, status);

CREATE INDEX IF NOT EXISTS idx_marketing_integrations_provider_account
  ON public.marketing_integrations (provider, external_account_id);


CREATE TABLE IF NOT EXISTS public.marketing_pages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id UUID NOT NULL,
  integration_id UUID NOT NULL,
  external_page_id TEXT NOT NULL,
  name TEXT,
  status TEXT NOT NULL DEFAULT 'disconnected',
  connected_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  disconnected_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT marketing_pages_empresa_fk
    FOREIGN KEY (empresa_id)
    REFERENCES public.empresas (id)
    ON DELETE RESTRICT,

  CONSTRAINT marketing_pages_integration_empresa_fk
    FOREIGN KEY (integration_id, empresa_id)
    REFERENCES public.marketing_integrations (id, empresa_id)
    ON DELETE RESTRICT,

  CONSTRAINT marketing_pages_id_empresa_unique
    UNIQUE (id, empresa_id),

  CONSTRAINT marketing_pages_id_integration_empresa_unique
    UNIQUE (id, integration_id, empresa_id),

  CONSTRAINT marketing_pages_integration_external_page_unique
    UNIQUE (integration_id, external_page_id),

  CONSTRAINT marketing_pages_external_page_not_empty
    CHECK (char_length(trim(external_page_id)) > 0),

  CONSTRAINT marketing_pages_status_check
    CHECK (status IN ('active', 'suspended', 'disconnected', 'deleted'))
);

CREATE INDEX IF NOT EXISTS idx_marketing_pages_empresa_status
  ON public.marketing_pages (empresa_id, status);

CREATE INDEX IF NOT EXISTS idx_marketing_pages_integration_status
  ON public.marketing_pages (integration_id, status);


CREATE TABLE IF NOT EXISTS public.marketing_forms (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id UUID NOT NULL,
  integration_id UUID NOT NULL,
  page_id UUID NOT NULL,
  external_form_id TEXT NOT NULL,
  name TEXT,
  status TEXT NOT NULL DEFAULT 'paused',
  selected_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  paused_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT marketing_forms_empresa_fk
    FOREIGN KEY (empresa_id)
    REFERENCES public.empresas (id)
    ON DELETE RESTRICT,

  CONSTRAINT marketing_forms_integration_empresa_fk
    FOREIGN KEY (integration_id, empresa_id)
    REFERENCES public.marketing_integrations (id, empresa_id)
    ON DELETE RESTRICT,

  CONSTRAINT marketing_forms_page_integration_empresa_fk
    FOREIGN KEY (page_id, integration_id, empresa_id)
    REFERENCES public.marketing_pages (id, integration_id, empresa_id)
    ON DELETE RESTRICT,

  CONSTRAINT marketing_forms_id_empresa_unique
    UNIQUE (id, empresa_id),

  CONSTRAINT marketing_forms_id_page_integration_empresa_unique
    UNIQUE (id, page_id, integration_id, empresa_id),

  CONSTRAINT marketing_forms_page_external_form_unique
    UNIQUE (page_id, external_form_id),

  CONSTRAINT marketing_forms_external_form_not_empty
    CHECK (char_length(trim(external_form_id)) > 0),

  CONSTRAINT marketing_forms_status_check
    CHECK (status IN ('active', 'paused', 'deleted'))
);

CREATE INDEX IF NOT EXISTS idx_marketing_forms_empresa_status
  ON public.marketing_forms (empresa_id, status);

CREATE INDEX IF NOT EXISTS idx_marketing_forms_integration_status
  ON public.marketing_forms (integration_id, status);

CREATE INDEX IF NOT EXISTS idx_marketing_forms_page_status
  ON public.marketing_forms (page_id, status);


CREATE TABLE IF NOT EXISTS public.marketing_lead_events (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id UUID NOT NULL,
  provider TEXT NOT NULL,
  integration_id UUID NOT NULL,
  page_id UUID NOT NULL,
  form_id UUID NOT NULL,
  leadgen_id TEXT NOT NULL,
  platform TEXT,
  campaign_external_id TEXT,
  adset_external_id TEXT,
  ad_external_id TEXT,
  campaign_name TEXT,
  adset_name TEXT,
  ad_name TEXT,
  processing_status TEXT NOT NULL DEFAULT 'received',
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_attempt_at TIMESTAMPTZ,
  next_attempt_at TIMESTAMPTZ,
  processing_started_at TIMESTAMPTZ,
  processed_at TIMESTAMPTZ,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  crm_lead_id UUID,
  error_code TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT marketing_lead_events_empresa_fk
    FOREIGN KEY (empresa_id)
    REFERENCES public.empresas (id)
    ON DELETE RESTRICT,

  CONSTRAINT marketing_lead_events_integration_empresa_fk
    FOREIGN KEY (integration_id, empresa_id)
    REFERENCES public.marketing_integrations (id, empresa_id)
    ON DELETE RESTRICT,

  CONSTRAINT marketing_lead_events_page_integration_empresa_fk
    FOREIGN KEY (page_id, integration_id, empresa_id)
    REFERENCES public.marketing_pages (id, integration_id, empresa_id)
    ON DELETE RESTRICT,

  CONSTRAINT marketing_lead_events_form_page_integration_empresa_fk
    FOREIGN KEY (form_id, page_id, integration_id, empresa_id)
    REFERENCES public.marketing_forms (id, page_id, integration_id, empresa_id)
    ON DELETE RESTRICT,

  CONSTRAINT marketing_lead_events_crm_lead_fk
    FOREIGN KEY (crm_lead_id)
    REFERENCES public.leads (id)
    ON DELETE SET NULL,

  CONSTRAINT marketing_lead_events_provider_leadgen_unique
    UNIQUE (provider, leadgen_id),

  CONSTRAINT marketing_lead_events_provider_not_empty
    CHECK (char_length(trim(provider)) > 0),

  CONSTRAINT marketing_lead_events_leadgen_not_empty
    CHECK (char_length(trim(leadgen_id)) > 0),

  CONSTRAINT marketing_lead_events_attempt_count_check
    CHECK (attempt_count >= 0),

  CONSTRAINT marketing_lead_events_processing_status_check
    CHECK (processing_status IN (
      'received',
      'processing',
      'imported',
      'associated',
      'duplicate',
      'pending',
      'error',
      'ignored'
    ))
);

CREATE INDEX IF NOT EXISTS idx_marketing_lead_events_empresa_received
  ON public.marketing_lead_events (empresa_id, received_at DESC);

CREATE INDEX IF NOT EXISTS idx_marketing_lead_events_empresa_status_received
  ON public.marketing_lead_events (empresa_id, processing_status, received_at DESC);

CREATE INDEX IF NOT EXISTS idx_marketing_lead_events_integration_status
  ON public.marketing_lead_events (integration_id, processing_status);

CREATE INDEX IF NOT EXISTS idx_marketing_lead_events_processing_next_attempt
  ON public.marketing_lead_events (processing_status, next_attempt_at)
  WHERE processing_status IN ('received', 'processing', 'pending', 'error');

CREATE INDEX IF NOT EXISTS idx_marketing_lead_events_page_received
  ON public.marketing_lead_events (page_id, received_at DESC);

CREATE INDEX IF NOT EXISTS idx_marketing_lead_events_form_received
  ON public.marketing_lead_events (form_id, received_at DESC);

CREATE INDEX IF NOT EXISTS idx_marketing_lead_events_crm_lead
  ON public.marketing_lead_events (crm_lead_id);

COMMENT ON TABLE public.marketing_integrations IS
  'Ligações externas de Marketing pertencentes a empresas OSFlow.';
COMMENT ON COLUMN public.marketing_integrations.credential_secret_id IS
  'Referência ao segredo protegido no backend; o valor do token não é armazenado nesta tabela.';

COMMENT ON TABLE public.marketing_pages IS
  'Páginas Meta autorizadas e associadas às ligações de Marketing.';
COMMENT ON TABLE public.marketing_forms IS
  'Formulários Meta selecionados para captação de leads.';

COMMENT ON TABLE public.marketing_lead_events IS
  'Eventos recebidos de plataformas de geração de leads e estado da respetiva importação CRM.';
COMMENT ON COLUMN public.marketing_lead_events.leadgen_id IS
  'Identificador externo único da submissão Meta.';
COMMENT ON COLUMN public.marketing_lead_events.error_message IS
  'Mensagem segura e útil; não deve incluir tokens, segredos ou payloads pessoais desnecessários.';

COMMIT;
