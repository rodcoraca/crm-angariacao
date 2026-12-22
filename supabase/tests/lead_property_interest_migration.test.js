const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const migrationPath = path.resolve(
  __dirname,
  "../migrations/20261222100000_db120_lead_property_interest.sql"
);
const migration = fs.readFileSync(migrationPath, "utf8");

test("DB-120 keeps the DB-118 RPC signature", () => {
  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.create_lead_with_initial_assignment/);
  assert.match(migration, /p_audit_details jsonb DEFAULT '\{\}'::jsonb/);
  assert.doesNotMatch(migration, /p_imovel_interesse text/);
  assert.doesNotMatch(migration, /p_referencia_imovel text/);
});

test("DB-120 persists optional property fields independently of DB-119", () => {
  assert.match(migration, /ADD COLUMN IF NOT EXISTS imovel_interesse text/);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS referencia_imovel text/);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS tipo_cliente text/);
  assert.match(migration, /v_dados_cadastro ->> 'imovel_interesse'/);
  assert.match(migration, /v_dados_cadastro ->> 'referencia_imovel'/);
  assert.match(migration, /v_dados_cadastro ->> 'tipo_cliente'/);
  assert.match(migration, /comprador.*vendedor/);
  assert.doesNotMatch(migration, /guard_usuarios_sensitive_update|20261220110000/);
});
