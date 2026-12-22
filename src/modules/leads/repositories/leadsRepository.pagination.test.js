const mockQuery = {
  select: jest.fn().mockReturnThis(),
  eq: jest.fn().mockReturnThis(),
  or: jest.fn().mockReturnThis(),
  order: jest.fn().mockReturnThis(),
  range: jest.fn()
};

jest.mock("../../../supabase", () => ({
  supabase: { from: jest.fn(() => mockQuery) }
}));

const { supabase } = require("../../../supabase");
const { fetchDashboardLeads } = require("./leadsRepository");

beforeEach(() => {
  for (const method of ["select", "eq", "or", "order"]) {
    mockQuery[method].mockReset().mockReturnThis();
  }
  mockQuery.range.mockReset();
  supabase.from.mockReset().mockReturnValue(mockQuery);
});

test("uses exact count and range for 20 leads per page", async () => {
  mockQuery.range.mockResolvedValue({ data: [], count: 41, error: null });

  await fetchDashboardLeads("empresa-1", { page: 2, pageSize: 20, filters: {} });

  expect(mockQuery.select).toHaveBeenCalledWith(
    expect.stringContaining("id, nome, telefone"),
    { count: "exact" }
  );
  expect(mockQuery.range).toHaveBeenCalledWith(20, 39);
  expect(mockQuery.order).toHaveBeenCalledWith("created_at", { ascending: false });
  expect(mockQuery.eq).toHaveBeenCalledWith("empresa_id", "empresa-1");
});

test("preserves type status agent and text filters with the same page range", async () => {
  mockQuery.range.mockResolvedValue({ data: [], count: 3, error: null });

  await fetchDashboardLeads("empresa-1", {
    page: 1,
    pageSize: 20,
    filters: {
      busca: "Maria",
      filtroTipo: "quente",
      filtroStatus: "novo",
      filtroUtilizador: "agente-1"
    }
  });

  expect(mockQuery.eq).toHaveBeenCalledWith("tipo", "quente");
  expect(mockQuery.eq).toHaveBeenCalledWith("status", "novo");
  expect(mockQuery.eq).toHaveBeenCalledWith("agente_id", "agente-1");
  expect(mockQuery.or).toHaveBeenCalledWith(
    "nome.ilike.%Maria%,telefone.ilike.%Maria%"
  );
  expect(mockQuery.range).toHaveBeenCalledWith(0, 19);
});
