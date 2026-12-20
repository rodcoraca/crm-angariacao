const fs = require("fs");
const path = require("path");
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const migrationPath = path.resolve(
  __dirname,
  "../migrations/20261219200000_db115_meta_oauth.sql"
);
const startPath = path.resolve(
  __dirname,
  "../functions/meta-oauth-start/index.ts"
);
const callbackPath = path.resolve(
  __dirname,
  "../functions/meta-oauth-callback/index.ts"
);
const helperPath = path.resolve(
  __dirname,
  "../functions/_shared/metaOAuth.ts"
);
const marketingPath = path.resolve(
  __dirname,
  "../../src/pages/Marketing.jsx"
);
const configPath = path.resolve(
  __dirname,
  "../config.toml"
);

const migration = fs.readFileSync(migrationPath, "utf8");
const start = fs.readFileSync(startPath, "utf8");
const callback = fs.readFileSync(callbackPath, "utf8");
const helper = fs.readFileSync(helperPath, "utf8");
const marketing = fs.readFileSync(marketingPath, "utf8");
const config = fs.readFileSync(configPath, "utf8");

describe("DB-115 Meta OAuth", () => {
  it("creates one OAuth state table with service_role-only RLS", () => {
    assert.match(migration, /CREATE TABLE IF NOT EXISTS public\.marketing_oauth_states/);
    assert.match(migration, /FORCE ROW LEVEL SECURITY/);
    assert.match(migration, /FROM PUBLIC, anon, authenticated/);
    assert.match(migration, /TO service_role/);
  });

  it("creates atomic state consumption protected against replay", () => {
    assert.match(migration, /consume_marketing_oauth_state/);
    assert.match(migration, /consumed_at IS NULL/);
    assert.match(migration, /expires_at > pg_catalog\.now\(\)/);
    assert.match(migration, /RETURNING state\.id/);
  });

  it("creates only create and edit Marketing platform permissions", () => {
    assert.match(migration, /marketing\.platforms\.create/);
    assert.match(migration, /marketing\.platforms\.edit/);
    assert.equal(
      (migration.match(/marketing\.platforms\.(create|edit)/g) || []).length >= 4,
      true
    );
  });

  it("uses HMAC-SHA256 state and validates the redirect", () => {
    assert.match(helper, /SHA-256/);
    assert.match(start, /META_OAUTH_STATE_SECRET/);
    assert.match(start, /META_OAUTH_REDIRECT_URI/);
    assert.match(callback, /payload\.redirectUri.*metaRedirectUri/);
  });

  it("consumes state before OAuth code exchange", () => {
    const consumeIndex = callback.indexOf("consume_marketing_oauth_state");
    const exchangeIndex = callback.indexOf("/oauth/access_token");
    assert.ok(consumeIndex >= 0);
    assert.ok(exchangeIndex > consumeIndex);
  });

  it("logs only non-sensitive OAuth permission RPC diagnostics", () => {
    const startSource = fs.readFileSync(startPath, "utf8");
    const instrumentationStart = startSource.indexOf('console.log("[OAuthPermission] rpc_result"');
    const instrumentationEnd = startSource.indexOf("});", instrumentationStart);
    assert.ok(instrumentationStart >= 0);
    assert.ok(instrumentationEnd > instrumentationStart);

    const instrumentation =
      startSource.slice(instrumentationStart, instrumentationEnd + 3);

    assert.match(instrumentation, /\[OAuthPermission\] rpc_result/);
    assert.match(instrumentation, /hasPermissionError: Boolean\(permissionError\)/);
    assert.match(instrumentation, /permissionErrorCode: permissionError\?\.code/);
    assert.match(instrumentation, /allowed: allowed === true/);
    assert.match(instrumentation, /reason: permissionError\s*\?\s*"rpc_error"\s*:\s*allowed === true\s*\?\s*"authorized"\s*:\s*"rpc_denied"/);
    assert.doesNotMatch(instrumentation, /permissionError\.message|authData\.user\.id|empresaId|token|JWT|secret/i);
  });

  it("revalidates profile, company and RBAC in the callback", () => {
    assert.match(callback, /account_status/);
    assert.match(callback, /profile\.ativo/);
    assert.match(callback, /marketing\.platforms\.create/);
    assert.match(callback, /profile\.empresa_id.*payload\.empresaId/);
  });

  it("stores Meta tokens only through DB-109 wrappers", () => {
    assert.match(callback, /marketing_vault_create_secret/);
    assert.match(callback, /marketing_vault_update_secret/);
    assert.doesNotMatch(callback, /vault\.create_secret/);
  });

  it("does not create personal-account integrations when no eligible pages exist", () => {
    assert.match(callback, /integrations\.length === 0/);
    assert.match(callback, /meta_oauth.*no_pages/);
    assert.doesNotMatch(callback, /integrations\.push\(\{\s*id:\s*userId/);
  });

  it("requests the five explicitly approved Meta scopes", () => {
    for (const scope of [
      "pages_show_list",
      "pages_read_engagement",
      "pages_manage_ads",
      "leads_retrieval",
      "ads_management"
    ]) {
      assert.match(start, new RegExp(scope));
    }
  });

  it("configures both Edge Functions and adds the minimal Marketing button", () => {
    assert.match(config, /\[functions\.meta-oauth-start\]/);
    assert.match(config, /\[functions\.meta-oauth-callback\]/);
    assert.match(config, /verify_jwt = false/);
    assert.match(marketing, /meta-oauth-start/);
    assert.match(marketing, /marketing\.platforms\.create/);
  });
});
