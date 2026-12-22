const mockQuery = {
  select: jest.fn().mockReturnThis(),
  in: jest.fn().mockReturnThis(),
  eq: jest.fn().mockReturnThis(),
  or: jest.fn().mockReturnThis(),
  order: jest.fn().mockReturnThis(),
  range: jest.fn()
};

jest.mock("../../../supabase", () => ({
  supabase: { from: jest.fn(() => mockQuery) }
}));

const { fetchLeadAuditHistory } = require("./leadsRepository");
const { supabase } = require("../../../supabase");

beforeEach(() => {
  for (const method of ["select", "in", "eq", "or", "order"]) {
    mockQuery[method].mockReset().mockReturnThis();
  }
  supabase.from.mockReturnValue(mockQuery);
  mockQuery.range.mockReset();
});

test("loads all history pages scoped to the lead and company", async () => {
  mockQuery.range
    .mockResolvedValueOnce({ data: Array.from({ length: 500 }, (_, id) => ({ id })), error: null })
    .mockResolvedValueOnce({ data: [{ id: 500 }], error: null });
  const result = await fetchLeadAuditHistory("lead-1", "empresa-1");
  expect(result.data).toHaveLength(501);
  expect(mockQuery.eq).toHaveBeenCalledWith("empresa_id", "empresa-1");
  expect(mockQuery.or).toHaveBeenCalledWith(expect.stringContaining('entidade_id.eq."lead-1"'));
  expect(mockQuery.range).toHaveBeenNthCalledWith(2, 500, 999);
});

test("reports a later page error instead of returning incomplete history", async () => {
  const error = new Error("Falha ao carregar");
  mockQuery.range
    .mockResolvedValueOnce({ data: Array.from({ length: 500 }, (_, id) => ({ id })), error: null })
    .mockResolvedValueOnce({ data: null, error });
  expect(await fetchLeadAuditHistory("lead-1", "empresa-1")).toEqual({ data: null, error });
});
