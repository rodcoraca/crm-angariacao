import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import Dashboard from "./Dashboard";

const mockUseDashboardLeads = jest.fn();

jest.mock("./dashboardStyles", () => ({
  createDashboardStyles: () => ({
    page: {},
    filtros: {},
    input: {},
    select: {},
    btnExport: {},
    tableWrapper: {},
    td: {},
    tdNome: {},
    cardDetalhe: {},
    headerDetalhe: {},
    obsBox: {},
    tipoBadge: {},
    clickableCell: {}
  })
}));

jest.mock("../theme/ThemeContext", () => ({
  useTheme: () => ({
    colors: { primary: "#0a84ff", surface: "#fff", surfaceSoft: "#f5f5f5", text: "#111", muted: "#777", border: "#ddd" },
    spacing: { xs: 4, sm: 8, md: 12, lg: 16 },
    borderRadius: { md: 8 },
    typography: { body: { fontSize: 14, fontWeight: 500 }, cardTitle: { fontSize: 16, fontWeight: 600 } },
    layout: { gap: 12, padding: 12 },
    elevation: ["none", "0 1px 2px #ddd"]
  })
}));

jest.mock("../modules/leads/hooks", () => ({
  useDashboardLeads: (...args) => mockUseDashboardLeads(...args)
}));

jest.mock("../components/ui/feedbackBus", () => ({
  notifyError: jest.fn(),
  notifySuccess: jest.fn()
}));

jest.mock("../components/ui/Table", () => ({
  __esModule: true,
  default: ({ columns = [], rows = [], compact = false }) => (
    <table data-compact={compact ? "true" : "false"}>
      <thead>
        <tr>
          {columns.map((column) => (
            <th key={column.key || column.title}>{column.title}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id}>
            {columns.map((column) => (
              <td key={`${row.id}-${column.key || column.title}`}>
                {typeof column.render === "function" ? column.render(row) : row[column.key]}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}));

jest.mock("../components/ui/Badge", () => ({
  __esModule: true,
  default: ({ children }) => <span>{children}</span>
}));

jest.mock("../components/ui/Card", () => ({
  __esModule: true,
  default: ({ children }) => <div>{children}</div>
}));

jest.mock("../components/ui/EmptyState", () => ({
  __esModule: true,
  default: ({ title, description }) => <div>{title}{description}</div>
}));

jest.mock("../components/ui/Loading", () => ({
  __esModule: true,
  default: ({ label }) => <div>{label}</div>
}));

jest.mock("../components/ui/Modal", () => ({
  __esModule: true,
  default: ({ children, open, title }) => (open ? <div><h2>{title}</h2>{children}</div> : null)
}));

jest.mock("../components/ui/Select", () => ({
  __esModule: true,
  default: ({ label, options = [], value, onChange }) => (
    <label>
      {label}
      <select value={value} onChange={onChange}>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  )
}));

jest.mock("../components/ui/PageHeader", () => ({
  __esModule: true,
  default: ({ title, subtitle, actions }) => <header><h1>{title}</h1><p>{subtitle}</p>{actions}</header>
}));

jest.mock("../components/ui/primitives/Section", () => ({
  __esModule: true,
  default: ({ children }) => <section>{children}</section>
}));

jest.mock("../components/ui/primitives/PageLayout", () => ({
  __esModule: true,
  default: ({ children }) => <div>{children}</div>
}));

jest.mock("../components/Button", () => ({
  __esModule: true,
  default: ({ children, onClick, ...props }) => <button onClick={onClick} {...props}>{children}</button>
}));

jest.mock("../Input", () => ({
  __esModule: true,
  default: ({ label, ...props }) => (
    <label>
      {label}
      <input {...props} />
    </label>
  )
}));

jest.mock("../modules/leads/services/leadsService", () => ({
  transferirLeadsEmLote: jest.fn()
}));

describe("Dashboard", () => {
  beforeEach(() => {
    mockUseDashboardLeads.mockReturnValue({
      filtroTipo: "",
      filtroStatus: "",
      filtroUtilizador: "",
      busca: "",
      leadSelecionado: null,
      dados: [
        {
          id: "lead-1",
          nome: "Ana Silva",
          telefone: "912345678",
          tipo: "quente",
          status: "novo",
          updated_at: "2025-01-10T00:00:00Z",
          agente_id: "agent-1",
          origem: "OLX"
        },
        {
          id: "lead-2",
          nome: "Bruno Costa",
          telefone: "923456789",
          tipo: "morno",
          status: "qualificado",
          updated_at: "2025-01-12T00:00:00Z",
          agente_id: "agent-2",
          origem: ""
        }
      ],
      opcoesUtilizador: [
        { label: "Agente 1", value: "agent-1" },
        { label: "Agente 2", value: "agent-2" }
      ],
      setFiltroTipo: jest.fn(),
      setFiltroStatus: jest.fn(),
      setFiltroUtilizador: jest.fn(),
      setBusca: jest.fn(),
      setLeadSelecionado: jest.fn(),
      exportarCSV: jest.fn(),
      refetchLeads: jest.fn(),
      getInteractiveCellProps: () => ({}),
      nomeAgente: (agenteId) => (agenteId === "agent-1" ? "Agente 1" : "Agente 2"),
      formatarData: (value) => (value ? "10/01/2025" : "—"),
      page: 1,
      total: 2,
      totalPages: 1,
      isLoading: false,
      setPage: jest.fn()
    });
  });

  it("mostra a coluna Origem com o provider da importação e fallback para traço quando ausente", () => {
    render(<Dashboard user={{ id: "user-1" }} onAbrirLead={jest.fn()} />);

    expect(screen.getByText("Origem")).toBeInTheDocument();
    expect(screen.getByText("OLX")).toBeInTheDocument();
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });

  it("mostra o total e os controlos de paginação", () => {
    mockUseDashboardLeads.mockReturnValue({
      filtroTipo: "",
      filtroStatus: "",
      filtroUtilizador: "",
      busca: "",
      leadSelecionado: null,
      dados: [],
      opcoesUtilizador: [],
      setFiltroTipo: jest.fn(),
      setFiltroStatus: jest.fn(),
      setFiltroUtilizador: jest.fn(),
      setBusca: jest.fn(),
      setLeadSelecionado: jest.fn(),
      exportarCSV: jest.fn(),
      refetchLeads: jest.fn(),
      getInteractiveCellProps: () => ({}),
      nomeAgente: () => "Agente",
      formatarData: () => "—",
      page: 1,
      total: 41,
      totalPages: 3,
      isLoading: false,
      setPage: jest.fn()
    });

    render(<Dashboard user={{ id: "user-1" }} onAbrirLead={jest.fn()} />);

    expect(screen.getByText("41 registos")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Anterior/ })).toBeInTheDocument();
  });

  it("renderiza a tabela de Leads em modo compacto", () => {
    render(<Dashboard user={{ id: "user-1" }} onAbrirLead={jest.fn()} />);
    expect(screen.getByRole("table")).toHaveAttribute("data-compact", "true");
  });
});
