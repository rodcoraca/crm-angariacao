import { render } from "@testing-library/react";
import SyncPreparationModal from "./SyncPreparationModal";

jest.mock("../ui/Modal", () => function MockModal({ open, children, footer }) {
  return open ? <div>{children}{footer}</div> : null;
});

jest.mock("../ui/Button", () => function MockButton({ children, loading, ...props }) {
  void loading;
  return <button {...props}>{children}</button>;
});

jest.mock("../../theme/ThemeContext", () => ({
  useTheme: () => ({
    colors: {
      border: "#ddd",
      text: "#111",
      muted: "#666",
      surface: "#fff",
      accent: "#007",
      danger: "#900"
    },
    borderRadius: { sm: "4px" },
    spacing: { xs: "4px", sm: "8px", md: "12px" },
    typography: {
      body: { fontSize: "14px" },
      caption: { fontSize: "12px" },
      fontFamily: "sans-serif"
    }
  })
}));

jest.mock("../../supabase", () => ({
  supabase: {
    rpc: jest.fn(async () => ({ data: { districts: ["Lisboa"] }, error: null }))
  }
}));

jest.mock("../../utils/empresaScope", () => ({
  resolveEmpresaId: jest.fn(async () => "empresa-1")
}));

jest.mock("../../providers/services/providers/ProviderSyncProfileService", () => ({
  loadProfile: jest.fn(async () => null),
  saveProfile: jest.fn(async () => null)
}));

jest.mock("../../providers/services/providers/providerSyncService", () => ({
  getProviderSyncStatuses: jest.fn()
}));

import { getProviderSyncStatuses } from "../../providers/services/providers/providerSyncService";

describe("SyncPreparationModal provider eligibility", () => {
  beforeEach(() => {
    getProviderSyncStatuses.mockResolvedValue({
      imovirtual: { canSync: true, sync_running: false },
      custojusto: { canSync: false, sync_running: false },
      olx: { canSync: false, sync_running: true }
    });
  });

  test("desselecciona bloqueados e ocupados, mantendo elegíveis seleccionáveis", async () => {
    const { findByTitle } = render(
      <SyncPreparationModal
        open
        onClose={jest.fn()}
        onConfirm={jest.fn()}
        providers={[
          { value: "imovirtual", label: "Imovirtual" },
          { value: "custojusto", label: "CustoJusto" },
          { value: "olx", label: "OLX" }
        ]}
      />
    );

    const imovirtual = await findByTitle("Imovirtual");
    const custojusto = await findByTitle("CustoJusto");
    const olx = await findByTitle("OLX");

    const imovirtualCheckbox = imovirtual.querySelector('input[type="checkbox"]');
    const custojustoCheckbox = custojusto.querySelector('input[type="checkbox"]');
    const olxCheckbox = olx.querySelector('input[type="checkbox"]');

    expect(imovirtualCheckbox.disabled).toBe(false);
    expect(imovirtualCheckbox.checked).toBe(true);
    expect(custojustoCheckbox.disabled).toBe(true);
    expect(olxCheckbox.disabled).toBe(true);
  });
});
