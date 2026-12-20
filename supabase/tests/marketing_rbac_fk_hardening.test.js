const fs = require("fs");
const path = require("path");
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const migrationPath = path.resolve(
  __dirname,
  "../migrations/20261218180000_db110_marketing_rbac_fk_hardening.sql"
);
const migration = fs.readFileSync(migrationPath, "utf8");

describe("DB-110 Marketing RBAC and CRM FK hardening", () => {
  it("updates only the four Marketing SELECT policies", () => {
    assert.equal((migration.match(/CREATE POLICY marketing_\w+_select/g) || []).length, 4);
    assert.doesNotMatch(migration, /\bALTER TABLE public\.usuarios\b/i);
    assert.doesNotMatch(migration, /\bCREATE FUNCTION\b/i);
    assert.doesNotMatch(migration, /\bCREATE TRIGGER\b/i);
  });

  it("requires active profile and tenant in every policy", () => {
    assert.equal((migration.match(/u\.auth_user_id = auth\.uid\(\)/g) || []).length, 4);
    assert.equal((migration.match(/u\.ativo = true/g) || []).length, 4);
    assert.equal((migration.match(/u\.account_status = 'active'/g) || []).length, 4);
    assert.equal(
      (migration.match(/u\.empresa_id = public\.current_empresa_id\(\)/g) || []).length,
      4
    );
  });

  it("uses direct RBAC tables without individual permissions or legacy helpers", () => {
    assert.doesNotMatch(migration, /usuarios\.permissoes|u\.permissoes|is_admin\(\)|has_role\(/);
    assert.match(migration, /JOIN public\.roles r/);
    assert.match(migration, /JOIN public\.role_permissions rp/);
    assert.match(migration, /JOIN public\.permissions p/);
    assert.equal((migration.match(/ur\.user_id = auth\.uid\(\)/g) || []).length >= 8, true);
  });

  it("maps platform and lead permissions to the intended tables", () => {
    assert.equal(
      (migration.match(/p\.code = 'marketing\.platforms\.view'/g) || []).length,
      3
    );
    assert.equal(
      (migration.match(/p\.code = 'marketing\.leads\.view'/g) || []).length,
      1
    );
  });

  it("preflights existing cross-company CRM references", () => {
    assert.match(migration, /LEFT JOIN public\.leads l/);
    assert.match(migration, /l\.empresa_id IS DISTINCT FROM mle\.empresa_id/);
    assert.match(migration, /v_invalid_count > 0/);
  });

  it("creates the composite unique key and composite CRM foreign key", () => {
    assert.match(migration, /UNIQUE \(id, empresa_id\)/);
    assert.match(migration, /marketing_lead_events_crm_lead_fk/);
    assert.match(migration, /FOREIGN KEY \(crm_lead_id, empresa_id\)/);
    assert.match(migration, /REFERENCES public\.leads \(id, empresa_id\)/);
    assert.match(migration, /ON DELETE SET NULL \(crm_lead_id\)/);
  });

  it("does not alter Leads behavior or create unrelated database objects", () => {
    assert.doesNotMatch(migration, /\bCREATE TABLE\b/i);
    assert.doesNotMatch(migration, /\bCREATE TRIGGER\b/i);
    assert.doesNotMatch(migration, /\bALTER TABLE public\.leads\b[^;]*(ENABLE|DISABLE|FORCE)/i);
  });
});
