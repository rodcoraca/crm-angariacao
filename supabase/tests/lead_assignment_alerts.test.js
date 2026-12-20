const fs = require("fs");
const path = require("path");
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const migrationPath = path.resolve(
  __dirname,
  "../migrations/20261218181000_db111_lead_assignment_alerts.sql"
);
const leadsServicePath = path.resolve(
  __dirname,
  "../../src/modules/leads/services/leadsService.js"
);
const fichaHookPath = path.resolve(
  __dirname,
  "../../src/modules/leads/hooks/useFichaLead.js"
);
const appPath = path.resolve(
  __dirname,
  "../../src/App.jsx"
);

const migration = fs.readFileSync(migrationPath, "utf8");
const leadsService = fs.readFileSync(leadsServicePath, "utf8");
const fichaHook = fs.readFileSync(fichaHookPath, "utf8");
const app = fs.readFileSync(appPath, "utf8");

describe("DB-111 lead assignment alerts", () => {
  it("extends lead_lembretes without changing conventional reminders", () => {
    assert.match(migration, /ADD COLUMN IF NOT EXISTS tipo text NOT NULL DEFAULT 'lembrete'/);
    assert.match(migration, /ADD COLUMN IF NOT EXISTS visualizado_at timestamptz/);
    assert.match(migration, /ADD COLUMN IF NOT EXISTS visualizado_por uuid/);
    assert.match(migration, /CHECK \(tipo IN \('lembrete', 'atribuicao_lead'\)\)/);
  });

  it("creates separate active indexes for reminders and assignment alerts", () => {
    assert.match(migration, /idx_lead_lembretes_unico_lembrete_ativo/);
    assert.match(migration, /WHERE tipo = 'lembrete'/);
    assert.match(migration, /idx_lead_lembretes_unico_alerta_ativo/);
    assert.match(migration, /WHERE tipo = 'atribuicao_lead'/);
  });

  it("creates transactional transfer and idempotent visualizacao RPCs", () => {
    assert.match(migration, /CREATE OR REPLACE FUNCTION public\.transfer_lead_assignment/);
    assert.match(migration, /CREATE OR REPLACE FUNCTION public\.mark_lead_assignment_alert_viewed/);
    assert.match(migration, /SELECT l\.\*[\s\S]*FOR UPDATE/);
  });

  it("validates identity, tenant, status and responsible", () => {
    assert.match(migration, /u\.auth_user_id = auth\.uid\(\)/);
    assert.match(migration, /u\.ativo = true/);
    assert.match(migration, /u\.account_status = 'active'/);
    assert.match(migration, /l\.empresa_id = v_actor\.empresa_id/);
    assert.match(migration, /u\.empresa_id = v_actor\.empresa_id/);
  });

  it("requires existing commercial transfer authorization rules", () => {
    assert.match(migration, /upper\(r\.code\).*ADMINISTRADOR/);
    assert.match(migration, /v_old_agente_id IS DISTINCT FROM v_actor\.id/);
    assert.doesNotMatch(migration, /usuarios\.permissoes|v_actor\.permissoes|__perfil/);
  });

  it("closes prior alerts and creates only for a changed responsible", () => {
    assert.match(migration, /v_old_agente_id IS NOT DISTINCT FROM p_novo_agente_id/);
    assert.match(migration, /tipo = 'atribuicao_lead'/);
    assert.match(migration, /WHERE lead_id = v_lead\.id[\s\S]*estado = 'ativo'/);
  });

  it("registers transfer and view audit events", () => {
    assert.match(migration, /'lead\.transfer'/);
    assert.match(migration, /'lead\.alert\.viewed'/);
    assert.match(migration, /'alertId', v_alert\.id/);
    assert.match(migration, /'leadId', p_lead_id/);
  });

  it("integrates transfer and bulk transfer with the RPC", () => {
    assert.match(leadsService, /supabase\.rpc\("transfer_lead_assignment"/);
    assert.match(leadsService, /p_novo_agente_id: novoResponsavelId/);
  });

  it("marks alerts only after the ficha loads and preserves navigation audit", () => {
    assert.match(fichaHook, /mark_lead_assignment_alert_viewed/);
    assert.match(fichaHook, /if \(result\.error\)[\s\S]*setProviderLead[\s\S]*mark_lead_assignment_alert_viewed/);
    assert.match(app, /registrarLog\("abrir_ficha_lead"/);
  });

  it("restricts RPC execution to authenticated role", () => {
    assert.match(migration, /REVOKE ALL ON FUNCTION public\.transfer_lead_assignment\(uuid, uuid, text\) FROM PUBLIC, anon/);
    assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.transfer_lead_assignment\(uuid, uuid, text\) TO authenticated/);
    assert.match(migration, /REVOKE ALL ON FUNCTION public\.mark_lead_assignment_alert_viewed\(uuid\) FROM PUBLIC, anon/);
    assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.mark_lead_assignment_alert_viewed\(uuid\) TO authenticated/);
  });
});
