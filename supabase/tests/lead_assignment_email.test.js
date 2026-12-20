const fs = require("fs");
const path = require("path");
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const migrationPath = path.resolve(
  __dirname,
  "../migrations/20261218183000_db113_notification_assignment_dedup.sql"
);
const servicePath = path.resolve(
  __dirname,
  "../functions/_shared/notifications/NotificationService.ts"
);
const edgePath = path.resolve(
  __dirname,
  "../functions/send-lead-assignment-email/index.ts"
);
const templatePath = path.resolve(
  __dirname,
  "../functions/_shared/notifications/templates/leadAssignment.ts"
);
const leadsServicePath = path.resolve(
  __dirname,
  "../../src/modules/leads/services/leadsService.js"
);
const configPath = path.resolve(
  __dirname,
  "../config.toml"
);
const providerPath = path.resolve(
  __dirname,
  "../functions/_shared/notifications/providers/VerpexProvider.ts"
);
const layoutPath = path.resolve(
  __dirname,
  "../functions/_shared/notifications/templates/layouts/osflowLayout.ts"
);
const demoRequestPath = path.resolve(
  __dirname,
  "../functions/_shared/notifications/templates/demoRequest.ts"
);
const publishedSchedulePath = path.resolve(
  __dirname,
  "../functions/_shared/notifications/PublishedScheduleEmailService.ts"
);

const migration = fs.readFileSync(migrationPath, "utf8");
const service = fs.readFileSync(servicePath, "utf8");
const edge = fs.readFileSync(edgePath, "utf8");
const template = fs.readFileSync(templatePath, "utf8");
const leadsService = fs.readFileSync(leadsServicePath, "utf8");
const config = fs.readFileSync(configPath, "utf8");
const provider = fs.readFileSync(providerPath, "utf8");
const layout = fs.readFileSync(layoutPath, "utf8");
const demoRequest = fs.readFileSync(demoRequestPath, "utf8");
const publishedSchedule = fs.readFileSync(publishedSchedulePath, "utf8");

describe("Lead assignment email integration", () => {
  it("creates an atomic unique index for alertId deduplication", () => {
    assert.match(migration, /notification_queue_lead_assignment_alert_unique/);
    assert.match(migration, /metadata->>'alertId'/);
    assert.match(migration, /lead_assignment_email/);
  });

  it("deduplicates notification_queue rows and permits retry of failed rows", () => {
    assert.match(service, /alreadyNotified/);
    assert.match(service, /existingRow\?\.status === "failed"/);
    assert.match(service, /queueAttempts/);
    assert.match(service, /queueError\?\.code === "23505" && alertId/);
    assert.match(service, /update\(\{[\s\S]*status: "pending"[\s\S]*attempts: queueAttempts/);
    assert.match(service, /\.eq\("status", "failed"\)[\s\S]*\.select\("id"\)/);
    assert.match(service, /if \(!acquiredRow\?\.id\)/);
    assert.equal(
      (service.match(/\.eq\("status", "failed"\)/g) || []).length,
      2
    );
  });

  it("creates a dedicated Edge Function that validates alert and responsible", () => {
    assert.match(edge, /atribuicao_lead/);
    assert.match(edge, /estado/);
    assert.match(edge, /responsavelId/);
    assert.match(edge, /NotificationService\.send/);
    assert.match(edge, /\.eq\("estado", "ativo"\)/);
  });

  it("uses the existing OSFlow layout and assignment metadata", () => {
    assert.match(template, /buildOsflowEmailLayout/);
    assert.match(template, /lead_assignment_email/);
    assert.match(template, /alertId/);
    assert.match(template, /leadId/);
  });

  it("configures the dedicated Edge Function", () => {
    assert.match(config, /\[functions\.send-lead-assignment-email\]/);
    assert.match(config, /verify_jwt = true/);
  });

  it("only invokes email after transferred or registered RPC results", () => {
    assert.match(leadsService, /data\?\.status === "transferred"/);
    assert.match(leadsService, /data\.alert_id/);
    assert.match(leadsService, /send-lead-assignment-email/);
  });

  it("uses the OSFlow orange shared layout and public logo", () => {
    assert.match(layout, /https:\/\/osflow\.pt\/logo-email\.png/);
    assert.match(layout, /width="140"/);
    assert.match(layout, /osflow-header[\s\S]*padding:14px 34px 12px/);
    assert.match(layout, /#ea6a16/);
    assert.match(layout, /href="\${OSFLOW_WEBSITE}"/);
    assert.doesNotMatch(layout, /comercial@osflow\.pt/);
  });

  it("presents OSFlow as sender while preserving the SMTP address", () => {
    assert.match(provider, /From: OSFlow </);
    assert.match(provider, /extractAddress\(config\.from\)/);
    assert.match(provider, /MAIL FROM:/);
  });

  it("uses the shared layout for demo request and published schedule emails", () => {
    assert.match(demoRequest, /buildOsflowEmailLayout/);
    assert.match(publishedSchedule, /buildOsflowEmailLayout/);
  });
});
