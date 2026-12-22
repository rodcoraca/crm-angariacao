jest.mock("../../audit/services", () => ({
  auditMutation: jest.fn((type, execute) => execute())
}));
jest.mock("../repositories/leadLembretesRepository", () => ({
  fetchLeadLembreteAtivo: jest.fn(),
  fetchLeadLembreteById: jest.fn(),
  fetchLeadLembretesConcluidos: jest.fn(),
  insertLeadLembrete: jest.fn(),
  updateLeadLembreteById: jest.fn()
}));
jest.mock("../repositories/leadsRepository", () => ({ fetchLeadById: jest.fn() }));
jest.mock("./leadPermissionService", () => ({ canManageLead: jest.fn(() => true) }));

const { auditMutation } = require("../../audit/services");
const { fetchLeadLembreteById, insertLeadLembrete, updateLeadLembreteById } = require("../repositories/leadLembretesRepository");
const { fetchLeadById } = require("../repositories/leadsRepository");
const { canManageLead } = require("./leadPermissionService");
const { alterarLeadLembrete, concluirLeadLembrete, criarLeadLembrete } = require("./leadLembretesService");

const user = { id: "auth-1", perfil_id: "user-1", empresa_id: "empresa-1" };

beforeEach(() => {
  jest.clearAllMocks();
  canManageLead.mockReturnValue(true);
  auditMutation.mockImplementation((type, execute) => execute());
  fetchLeadById.mockResolvedValue({ data: { id: "lead-1" }, error: null });
  insertLeadLembrete.mockResolvedValue({ data: [], error: null });
  updateLeadLembreteById.mockResolvedValue({ data: [], error: null });
  fetchLeadLembreteById.mockResolvedValue({ data: {
    lead_id: "lead-1", criado_por: "user-1", tipo: "lembrete",
    data_lembrete: "2026-12-23", hora_lembrete: "15:00:00", estado: "ativo"
  }, error: null });
});

test("records the available reminder details on creation", async () => {
  const result = await criarLeadLembrete({ leadId: "lead-1", user, dataLembrete: "2026-12-23", horaLembrete: "15:00" });
  expect(result.error).toBeNull();
  expect(auditMutation.mock.calls[0][2].metadata.after).toEqual(expect.objectContaining({
    data_lembrete: "2026-12-23", hora_lembrete: "15:00", estado: "ativo",
    tipo: "lembrete", criado_por: "user-1"
  }));
});

test("does not create an audit event for an unchanged reminder", async () => {
  const result = await alterarLeadLembrete({ lembreteId: "reminder-1", user, dataLembrete: "2026-12-23", horaLembrete: "15:00" });
  expect(result.error).toBeNull();
  expect(updateLeadLembreteById).not.toHaveBeenCalled();
  expect(auditMutation).not.toHaveBeenCalled();
});

test("keeps the previous schedule in the completion event", async () => {
  const result = await concluirLeadLembrete({ lembreteId: "reminder-1", user });
  expect(result.error).toBeNull();
  expect(auditMutation.mock.calls[0][2].metadata.before).toEqual(expect.objectContaining({
    data_lembrete: "2026-12-23", hora_lembrete: "15:00:00", criado_por: "user-1"
  }));
});
