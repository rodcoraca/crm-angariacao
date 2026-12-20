const fs = require("fs");
const path = require("path");
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const migrationPath = path.resolve(
  __dirname,
  "../migrations/20261219220000_db117_osflow_permission_context_fix.sql"
);
const migration = fs.readFileSync(migrationPath, "utf8");

describe("DB-117 osflow_has_permission context fix", () => {
  it("uses PostgREST JWT role first and auth.jwt as fallback", () => {
    assert.match(migration, /request\.jwt\.claim\.role/);
    assert.match(migration, /auth\.jwt\(\) ->> 'role'/);
    assert.doesNotMatch(migration, /pg_catalog\.coalesce/);
  });

  it("requires an actor UUID for service-role execution", () => {
    assert.match(migration, /IF v_is_service_role THEN/);
    assert.match(migration, /IF p_actor_auth_user_id IS NULL THEN/);
    assert.match(migration, /v_actor_auth_user_id := p_actor_auth_user_id/);
  });

  it("forces authenticated requests to use auth.uid and reject actor mismatch", () => {
    assert.match(migration, /v_actor_auth_user_id := auth\.uid\(\)/);
    assert.match(migration, /p_actor_auth_user_id IS NOT NULL/);
    assert.match(migration, /p_actor_auth_user_id IS DISTINCT FROM v_actor_auth_user_id/);
  });

  it("preserves active profile, RBAC, tenant and ADMIN logic", () => {
    assert.match(migration, /u\.ativo = true/);
    assert.match(migration, /u\.account_status = 'active'/);
    assert.match(migration, /r\.is_active = true/);
    assert.match(migration, /p\.is_active = true/);
    assert.match(migration, /pg_catalog\.upper\(r\.code\) = 'ADMIN'/);
    assert.match(migration, /v_profile_company_id IS DISTINCT FROM p_empresa_id/);
  });

  it("preserves SECURITY DEFINER, STABLE, search_path and grants", () => {
    assert.match(migration, /LANGUAGE plpgsql/);
    assert.match(migration, /STABLE/);
    assert.match(migration, /SECURITY DEFINER/);
    assert.match(migration, /SET search_path = ''/);
    assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.osflow_has_permission\(text, uuid, uuid\)/);
    assert.match(migration, /TO authenticated, service_role/);
  });

  it("does not modify tables or permissions", () => {
    assert.doesNotMatch(migration, /\bCREATE TABLE\b/i);
    assert.doesNotMatch(migration, /\bALTER TABLE\b/i);
    assert.doesNotMatch(migration, /\bINSERT INTO public\.permissions\b/i);
    assert.doesNotMatch(migration, /\bINSERT INTO public\.role_permissions\b/i);
  });
});
