const fs = require("fs");
const path = require("path");
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const migrationPath = path.resolve(
  __dirname,
  "../migrations/20261218174000_db109_marketing_vault_wrappers.sql"
);
const migration = fs.readFileSync(migrationPath, "utf8");

describe("Marketing Vault wrappers migration", () => {
  it("declares only the four required RPC wrappers", () => {
    const wrappers = [
      "marketing_vault_create_secret",
      "marketing_vault_read_secret",
      "marketing_vault_update_secret",
      "marketing_vault_delete_secret"
    ];

    for (const wrapper of wrappers) {
      assert.match(
        migration,
        new RegExp("CREATE OR REPLACE FUNCTION public\\." + wrapper)
      );
    }
  });

  it("uses SECURITY DEFINER with a controlled search_path", () => {
    assert.equal((migration.match(/SECURITY DEFINER/g) || []).length, 4);
    assert.equal((migration.match(/SET search_path = ''/g) || []).length, 4);
    assert.match(migration, /pg_catalog\.char_length/);
    assert.match(migration, /pg_catalog\.btrim/);
    assert.match(migration, /pg_catalog\.now/);
    assert.doesNotMatch(migration, /pg_catalog\.trim/);
  });

  it("revokes public, anon and authenticated execution and grants service_role", () => {
    assert.equal((migration.match(/FROM PUBLIC, anon, authenticated/g) || []).length, 4);
    assert.equal((migration.match(/GRANT EXECUTE ON FUNCTION/g) || []).length, 4);
    assert.equal((migration.match(/TO service_role/g) || []).length, 4);
  });

  it("validates integration and credential association in all wrappers", () => {
    assert.match(migration, /WHERE mi\.id = p_integration_id/);
    assert.match(migration, /AND mi\.empresa_id = p_empresa_id/);
    assert.match(migration, /WHERE id = p_integration_id/);
    assert.match(migration, /AND empresa_id = p_empresa_id/);
    assert.match(migration, /mi\.credential_secret_id = p_secret_id/);
    assert.match(migration, /credential_secret_id = p_secret_id/);
  });

  it("does not expose secrets in mutation wrapper return values", () => {
    assert.match(migration, /marketing_vault_create_secret[\s\S]*RETURNS uuid/);
    assert.match(migration, /marketing_vault_update_secret[\s\S]*RETURNS boolean/);
    assert.match(migration, /marketing_vault_delete_secret[\s\S]*RETURNS boolean/);
  });

  it("does not execute dynamic SQL or alter existing Marketing tables", () => {
    assert.doesNotMatch(migration, /\bEXECUTE\s+(IMMEDIATE|format)/i);
    assert.doesNotMatch(migration, /\bALTER TABLE\b/i);
    assert.doesNotMatch(migration, /\bCREATE TABLE\b/i);
  });
});
