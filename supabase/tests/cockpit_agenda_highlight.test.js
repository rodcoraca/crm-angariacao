const fs = require("fs");
const path = require("path");
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const homePath = path.resolve(
  __dirname,
  "../../src/pages/Home.jsx"
);
const cssPath = path.resolve(
  __dirname,
  "../../src/pages/Home.css"
);

const home = fs.readFileSync(homePath, "utf8");
const css = fs.readFileSync(cssPath, "utf8");

describe("Cockpit Agenda pending highlight", () => {
  it("considers reminders and assignment alerts when checking pending items", () => {
    assert.match(home, /item\.tipoAgenda === "lembrete"/);
    assert.match(home, /item\.tipoAgenda === "alerta_atribuicao"/);
  });

  it("adds the pending class only through the computed agenda condition", () => {
    assert.match(home, /temPendenciasAgenda/);
    assert.match(home, /cockpit-agenda-panel--pending/);
  });

  it("uses a subtle amber highlight and preserves the normal Agenda panel", () => {
    assert.match(css, /\.cockpit-agenda-panel--pending\s*\{/);
    assert.match(css, /border-color:\s*#e4b84b/);
    assert.match(css, /#fffaf0/);
  });
});
