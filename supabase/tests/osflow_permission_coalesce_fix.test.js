const fs = require("fs");
const path = require("path");
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const migrationPath = path.resolve(
  __dirname,
  "../migrations/20261219210000_db116_osflow_permission_coalesce_fix.sql"
);
const migration = fs.readFileSync(migrationPath, "utf8");

describe("DB-116 osflow_has_permission COALESCE fix", () => {
  it("replaces pg_catalog.coalesce with SQL COALESCE", () => {
    assert.doesNotMatch(migration, /pg_catalog\.coalesce/);
    assert.match(
      migration,
      /coalesce\s*\(\s*pg_catalog\.current_setting\('request\.jwt\.claim\.role', true\)\s*,\s*''\s*\)/,
    );
  });

  it("preserves the helper signature and SECURITY DEFINER settings", () => {
    assert.match(
      migration,
      /CREATE OR REPLACE FUNCTION public\.osflow_has_permission\(\s*p_permission_code text,\s*p_empresa_id uuid,\s*p_actor_auth_user_id uuid DEFAULT NULL\s*\)/,
    );
    assert.match(migration, /RETURNS boolean/);
    assert.match(migration, /LANGUAGE plpgsql/);
    assert.match(migration, /STABLE/);
    assert.match(migration, /SECURITY DEFINER/);
    assert.match(migration, /SET search_path = ''/);
  });

  it("preserves active profile, role and permission validation", () => {
    assert.match(migration, /u\.ativo = true/);
    assert.match(migration, /u\.account_status = 'active'/);
    assert.match(migration, /r\.is_active = true/);
    assert.match(migration, /p\.is_active = true/);
    assert.match(migration, /ur\.user_id = v_actor_auth_user_id/);
  });

  it("preserves global and company ADMIN authorization", () => {
    assert.match(migration, /pg_catalog\.upper\(r\.code\) = 'ADMIN'/);
    assert.match(migration, /ur\.empresa_id IS NULL/);
    assert.match(migration, /ur\.empresa_id = p_empresa_id/);
  });

  it("preserves grants and does not alter permissions or tables", () => {
    assert.match(migration, /REVOKE ALL ON FUNCTION public\.osflow_has_permission\(text, uuid, uuid\)/);
    assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.osflow_has_permission\(text, uuid, uuid\)/);
    assert.match(migration, /TO authenticated, service_role/);
    assert.doesNotMatch(migration, /\bCREATE TABLE\b/i);
    assert.doesNotMatch(migration, /\bINSERT INTO public\.permissions\b/i);
    assert.doesNotMatch(migration, /\bINSERT INTO public\.role_permissions\b/i);
  });
});
