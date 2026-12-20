const fs = require("fs");
const path = require("path");
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const migrationPath = path.resolve(
  __dirname,
  "../migrations/20261219183000_db114_user_rbac_security.sql"
);
const sendInvitePath = path.resolve(
  __dirname,
  "../functions/send-user-invite/index.ts"
);
const reactivatePath = path.resolve(
  __dirname,
  "../functions/reactivate-user/index.ts"
);

const migration = fs.readFileSync(migrationPath, "utf8");
const sendInvite = fs.readFileSync(sendInvitePath, "utf8");
const reactivate = fs.readFileSync(reactivatePath, "utf8");

describe("DB-114 user and Marketing RBAC security", () => {
  it("creates one central permission helper and reuses it in all four Marketing policies", () => {
    assert.match(migration, /CREATE OR REPLACE FUNCTION public\.osflow_has_permission/);
    assert.match(migration, /ur\.user_id = v_actor_auth_user_id/);
    assert.doesNotMatch(migration, /u\.permissoes|usuarios\.permissoes/);
    assert.equal(
      (migration.match(/public\.osflow_has_permission\(/g) || []).length >= 7,
      true
    );
  });

  it("validates active profile, account, active role and active permission", () => {
    assert.match(migration, /u\.ativo = true/);
    assert.match(migration, /u\.account_status = 'active'/);
    assert.match(migration, /r\.is_active = true/);
    assert.match(migration, /p\.is_active = true/);
  });

  it("preserves global and company ADMIN semantics", () => {
    assert.match(migration, /pg_catalog\.upper\(r\.code\) = 'ADMIN'/);
    assert.match(migration, /ur\.empresa_id IS NULL/);
  });

  it("protects sensitive usuario columns and blocks self changes", () => {
    assert.match(migration, /CREATE TRIGGER guard_usuarios_sensitive_update/);
    assert.match(migration, /NEW\.empresa_id IS DISTINCT FROM OLD\.empresa_id/);
    assert.match(migration, /NEW\.ativo IS DISTINCT FROM OLD\.ativo/);
    assert.match(migration, /NEW\.account_status IS DISTINCT FROM OLD\.account_status/);
    assert.match(migration, /NEW\.permissoes IS DISTINCT FROM OLD\.permissoes/);
    assert.match(migration, /NEW\.auth_user_id IS DISTINCT FROM OLD\.auth_user_id/);
    assert.match(migration, /OLD\.auth_user_id IS NOT DISTINCT FROM v_actor_auth_user_id/);
  });

  it("uses current_user for the trigger and validates the service-role JWT only in the helper", () => {
    assert.match(migration, /current_user::text/);
    assert.doesNotMatch(migration, /session_user::text/);
    assert.match(migration, /request\.jwt\.claim\.role/);
    const triggerBlock = migration.split(
      "CREATE OR REPLACE FUNCTION public.guard_usuarios_sensitive_update()"
    )[1] || "";
    assert.doesNotMatch(triggerBlock, /request\.jwt\.claim\.role/);
  });

  it("limits individual permissions to the operator tenant in both Edge Functions", () => {
    for (const source of [sendInvite, reactivate]) {
      assert.match(source, /operatorProfile\.empresa_id.*empresaId/);
      assert.match(source, /return false/);
    }
  });

  it("requires users.edit for source and target tenants", () => {
    assert.match(migration, /'users\.edit'/);
    assert.match(migration, /OLD\.empresa_id/);
    assert.match(migration, /NEW\.empresa_id/);
  });

  it("does not alter DB-110, DB-111, DB-112 or DB-113", () => {
    assert.doesNotMatch(migration, /marketing_lead_events_crm_lead_fk/i);
    assert.doesNotMatch(migration, /create_lead_with_initial_assignment/i);
    assert.doesNotMatch(migration, /transfer_lead_assignment/i);
    assert.doesNotMatch(migration, /notification_queue_lead_assignment_alert_unique/i);
  });

  it("requires active operators and users.edit in both user administration edges", () => {
    for (const source of [sendInvite, reactivate]) {
      assert.match(source, /account_status/);
      assert.match(source, /operatorProfile\.ativo/);
      assert.match(source, /roles!inner\(code,is_active\)/);
      assert.doesNotMatch(source, /\.eq\("is_primary", true\)/);
      assert.match(source, /"ADMIN"/);
    }
  });
});
