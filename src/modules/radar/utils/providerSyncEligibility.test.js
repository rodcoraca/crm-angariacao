import { getEligibleProviders, isProviderEligible } from "./providerSyncEligibility";

describe("providerSyncEligibility", () => {
  const providerCodes = ["imovirtual", "custojusto", "olx"];

  test.each([
    ["Imovirtual disponível, CustoJusto bloqueado, OLX ocupado", { imovirtual: { canSync: true, sync_running: false }, custojusto: { canSync: false, sync_running: false }, olx: { canSync: false, sync_running: true } }, ["imovirtual"]],
    ["Imovirtual bloqueado, CustoJusto disponível, OLX ocupado", { imovirtual: { canSync: false, sync_running: false }, custojusto: { canSync: true, sync_running: false }, olx: { canSync: false, sync_running: true } }, ["custojusto"]],
    ["Imovirtual ocupado, CustoJusto disponível, OLX bloqueado", { imovirtual: { canSync: false, sync_running: true }, custojusto: { canSync: true, sync_running: false }, olx: { canSync: false, sync_running: false } }, ["custojusto"]],
    ["Imovirtual bloqueado, CustoJusto bloqueado, OLX ocupado", { imovirtual: { canSync: false, sync_running: false }, custojusto: { canSync: false, sync_running: false }, olx: { canSync: false, sync_running: true } }, []],
    ["Todos bloqueados", { imovirtual: { canSync: false, sync_running: false }, custojusto: { canSync: false, sync_running: false }, olx: { canSync: false, sync_running: false } }, []],
    ["Imovirtual disponível, CustoJusto disponível, OLX ocupado", { imovirtual: { canSync: true, sync_running: false }, custojusto: { canSync: true, sync_running: false }, olx: { canSync: false, sync_running: true } }, ["imovirtual", "custojusto"]]
  ])("%s", (_description, statuses, expected) => {
    expect(getEligibleProviders(providerCodes, statuses)).toEqual(expected);
  });

  test("estado indisponível não é elegível", () => {
    expect(isProviderEligible(null)).toBe(false);
    expect(isProviderEligible({ canSync: true, sync_running: true })).toBe(false);
  });
});
