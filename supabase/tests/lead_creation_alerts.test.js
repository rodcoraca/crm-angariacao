const fs = require("fs");
const path = require("path");
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const migrationPath = path.resolve(
  __dirname,
  "../migrations/20261218182000_db112_lead_creation_alerts.sql"
);
const leadsServicePath = path.resolve(
  __dirname,
  "../../src/modules/leads/services/leadsService.js"
);
const radarServicePath = path.resolve(
  __dirname,
  "../../src/modules/radar/services/radarService.js"
);

const migration = fs.readFileSync(migrationPath, "utf8");
const leadsService = fs.readFileSync(leadsServicePath, "utf8");
const radarService = fs.readFileSync(radarServicePath, "utf8");

describe("DB-112 lead creation alerts", () => {
  it("creates lead and assignment alert through one RPC", () => {
    assert.match(migration, /CREATE OR REPLACE FUNCTION public\.create_lead_with_initial_assignment/);
    assert.match(migration, /INSERT INTO public\.leads \(/);
    assert.match(migration, /INSERT INTO public\.lead_lembretes \(/);
    assert.doesNotMatch(migration, /register_initial_lead_assignment/);
    assert.match(migration, /'atribuicao_lead'/);
    assert.match(migration, /criado_por\s*,[\s\S]{0,220}v_responsavel_id/);
  });

  it("validates actor, lead, responsible and company", () => {
    assert.match(migration, /u\.auth_user_id = auth\.uid\(\)/);
    assert.match(migration, /u\.ativo = true/);
    assert.match(migration, /u\.account_status = 'active'/);
    assert.match(migration, /l\.empresa_id = v_actor\.empresa_id/);
    assert.match(migration, /u\.empresa_id = v_actor\.empresa_id/);
  });

  it("does not alert for self assignment and rejects missing responsible", () => {
    assert.match(migration, /v_responsavel_id IS DISTINCT FROM v_actor\.id/);
    assert.match(migration, /responsavel_invalido/);
    assert.match(migration, /v_responsavel_id IS NOT NULL/);
  });

  it("allows active users to create for themselves or without responsible", () => {
    assert.match(migration, /v_responsavel_id IS DISTINCT FROM v_actor\.id/);
    assert.match(migration, /DIRETOR COMERCIAL/);
    assert.doesNotMatch(migration, /crm\.create/);
    assert.match(migration, /v_responsavel_id IS DISTINCT FROM v_actor\.id[\s\S]*permission_denied/);
    assert.match(migration, /v_responsavel_id := NULL/);
  });

  it("is idempotent and audits creation without lead.transfer", () => {
    assert.match(migration, /l\.telefone = p_telefone/);
    assert.match(migration, /lead\.alert\.created/);
    assert.doesNotMatch(migration, /lead\.transfer/);
  });

  it("does not continue after duplicate lead detection", () => {
    assert.match(leadsService, /if \(leadExistenteResult\.lead\)[\s\S]*duplicateLead/);
  });

  it("integrates initial assignment after successful lead creation", () => {
    assert.match(leadsService, /create_lead_with_initial_assignment/);
    assert.match(leadsService, /p_responsavel_id: payload\.agente_id/);
    assert.doesNotMatch(leadsService, /register_initial_lead_assignment/);
  });

  it("passes a Radar responsible when provided", () => {
    assert.match(radarService, /const payload = mapOpportunityToLeadPayload/);
    assert.match(radarService, /salvarLeadFluxo\(payload\)/);
  });

  it("restricts the RPC to authenticated users", () => {
    assert.match(
      migration,
      /REVOKE ALL ON FUNCTION public\.create_lead_with_initial_assignment[\s\S]*FROM PUBLIC, anon/
    );
    assert.match(
      migration,
      /GRANT EXECUTE ON FUNCTION public\.create_lead_with_initial_assignment[\s\S]*TO authenticated/
    );
  });
});
