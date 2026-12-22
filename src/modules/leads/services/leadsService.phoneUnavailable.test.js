jest.mock("../repositories/leadsRepository", () => ({
  fetchLeadById: jest.fn(),
  fetchLeadByTelefone: jest.fn(),
  fetchLeadByTelefoneExcludingId: jest.fn(),
  fetchLeadsByTipo: jest.fn(),
  fetchDashboardLeads: jest.fn(),
  fetchProviderLeadByCrmLeadId: jest.fn(),
  fetchLeadAuditHistory: jest.fn(),
  fetchAuditActorProfiles: jest.fn(),
  insertLead: jest.fn(),
  updateLeadById: jest.fn()
}));

jest.mock("../repositories/leadLembretesRepository", () => ({
  fetchLeadLembreteAtivo: jest.fn()
}));

jest.mock("./leadLembretesService", () => ({
  alterarLeadLembrete: jest.fn(),
  carregarHistoricoLeadLembretes: jest.fn(),
  concluirLeadLembrete: jest.fn(),
  criarLeadLembrete: jest.fn()
}));

jest.mock("./agentService", () => ({
  carregarAgentesParaFicha: jest.fn(async () => []),
  resolverNomeAgente: jest.fn(() => "Agente"),
  obterNomeUtilizadorAtual: jest.fn(() => "Agente Atual")
}));

jest.mock("../../../components/ui/feedbackBus", () => ({
  notifyError: jest.fn(),
  notifyInfo: jest.fn(),
  notifySuccess: jest.fn()
}));

jest.mock("../../audit/services", () => ({
  auditMutation: jest.fn((eventType, execute) => execute())
}));

jest.mock("../../../supabase", () => ({
  supabase: {
    rpc: jest.fn()
  }
}));

jest.mock("./leadPermissionService", () => ({
  canManageLead: jest.fn(() => true),
  canTransferLead: jest.fn(() => true)
}));

const {
  fetchLeadById,
  fetchLeadByTelefone,
  fetchLeadByTelefoneExcludingId,
  fetchProviderLeadByCrmLeadId,
  fetchLeadAuditHistory,
  fetchAuditActorProfiles,
  insertLead,
  updateLeadById
} = require("../repositories/leadsRepository");
const { fetchLeadLembreteAtivo } = require("../repositories/leadLembretesRepository");
const { carregarHistoricoLeadLembretes, criarLeadLembrete } = require("./leadLembretesService");
const { carregarAgentesParaFicha } = require("./agentService");
const { auditMutation } = require("../../audit/services");
const { canManageLead } = require("./leadPermissionService");
const { carregarFichaLead, carregarHistoricoLead, salvarFichaLead, salvarLeadFluxo, salvarObservacaoLead } = require("./leadsService");
const { supabase } = require("../../../supabase");
const FichaLead = require("../../../FichaLead").default;
const React = require("react");
const { render, screen, fireEvent, waitFor } = require("@testing-library/react");
const { ThemeProvider } = require("../../../theme/ThemeContext");
const { NavigationGuard } = require("../../../shared/navigation");

const user = {
  id: "auth-user-1",
  perfil_id: "user-1",
  empresa_id: "empresa-1",
  permissoes: { __perfil: "administrador" }
};

const baseForm = {
  nome: "Maria",
  telefone: "",
  telefone_nao_disponivel: false,
  tipo: "morno",
  origem: "site",
  observacoes: "",
  imovel_interesse: "",
  referencia_imovel: "",
  tipo_cliente: "",
  status: "novo",
  agente_id: "",
  data_visita: "",
  hora_visita: "",
  local_visita: "",
  status_visita: "",
  lembrete_ativo: false,
  data_lembrete: "",
  hora_lembrete: "",
  lembrete_opcao: "0"
};

const leadAtual = {
  id: "lead-1",
  nome: "Maria",
  telefone: null,
  telefone_nao_disponivel: false,
  tipo: "morno",
  origem: "site",
  observacoes: "",
  imovel_interesse: "",
  referencia_imovel: "",
  tipo_cliente: "",
  status: "novo",
  agente_id: "user-1",
  data_visita: null,
  hora_visita: null,
  local_visita: null,
  status_visita: null
};

describe("leadsService phone-unavailable save flow", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    auditMutation.mockImplementation((eventType, execute) => execute());
    canManageLead.mockReturnValue(true);
    carregarHistoricoLeadLembretes.mockResolvedValue({ data: [], error: null });
    criarLeadLembrete.mockResolvedValue({ error: null });
    carregarAgentesParaFicha.mockResolvedValue([]);
    fetchLeadById.mockResolvedValue({ data: { ...leadAtual }, error: null });
    fetchLeadByTelefone.mockResolvedValue({ data: null, error: null });
    fetchLeadByTelefoneExcludingId.mockResolvedValue({ data: null, error: null });
    fetchLeadLembreteAtivo.mockResolvedValue({ data: null, error: null });
    fetchProviderLeadByCrmLeadId.mockResolvedValue({ data: null, error: null });
    fetchLeadAuditHistory.mockResolvedValue({ data: [], error: null });
    fetchAuditActorProfiles.mockResolvedValue({ data: [], error: null });
    insertLead.mockResolvedValue({ data: { id: "lead-created" }, error: null });
    updateLeadById.mockResolvedValue({ data: { id: "lead-1" }, error: null });
    supabase.rpc.mockResolvedValue({
      data: { status: "registered", lead_id: "lead-created", responsavel_id: "user-1" },
      error: null
    });
  });

  test("saves a valid normalized phone with the unavailable flag false", async () => {
    const result = await salvarFichaLead({
      leadId: "lead-1",
      form: { ...baseForm, telefone: "+351 912 345 678" },
      user
    });

    expect(result).toEqual({ error: null });
    expect(fetchLeadByTelefoneExcludingId).toHaveBeenCalledWith("lead-1", "351912345678", "empresa-1");
    expect(updateLeadById).toHaveBeenCalledWith(
      "lead-1",
      expect.objectContaining({ telefone: "351912345678", telefone_nao_disponivel: false }),
      "empresa-1"
    );
  });

  test("rejects an invalid phone and preserves the existing error", async () => {
    const result = await salvarFichaLead({
      leadId: "lead-1",
      form: { ...baseForm, telefone: "123" },
      user
    });

    expect(result.error).toMatchObject({
      message: "Informe o telefone com 12 dígitos (indicativo + 9 dígitos).",
      invalidPhone: true
    });
    expect(fetchLeadByTelefoneExcludingId).not.toHaveBeenCalled();
    expect(updateLeadById).not.toHaveBeenCalled();
  });

  test.each([false, "true", 1])("does not allow an empty phone unless the flag is boolean true (%p)", async (flag) => {
    const result = await salvarFichaLead({
      leadId: "lead-1",
      form: { ...baseForm, telefone: null, telefone_nao_disponivel: flag },
      user
    });

    expect(result.error).toMatchObject({ invalidPhone: true });
    expect(updateLeadById).not.toHaveBeenCalled();
  });

  test.each(["", null])("saves an empty phone as unavailable (%s)", async (telefone) => {
    const result = await salvarFichaLead({
      leadId: "lead-1",
      form: { ...baseForm, telefone, telefone_nao_disponivel: true },
      user
    });

    expect(result).toEqual({ error: null });
    expect(fetchLeadByTelefoneExcludingId).not.toHaveBeenCalled();
    expect(updateLeadById).toHaveBeenCalledWith(
      "lead-1",
      expect.objectContaining({ telefone: null, telefone_nao_disponivel: true }),
      "empresa-1"
    );
  });

  test("converts an existing phone to unavailable when explicitly checked", async () => {
    fetchLeadById.mockResolvedValue({
      data: { ...leadAtual, telefone: "351912345678", telefone_nao_disponivel: false },
      error: null
    });

    const result = await salvarFichaLead({
      leadId: "lead-1",
      form: { ...baseForm, telefone: "", telefone_nao_disponivel: true },
      user
    });

    expect(result.error).toBeNull();
    expect(updateLeadById).toHaveBeenCalledWith(
      "lead-1",
      expect.objectContaining({ telefone: null, telefone_nao_disponivel: true }),
      "empresa-1"
    );
  });

  test("saves a newly entered phone when changing from unavailable to available", async () => {
    fetchLeadById.mockResolvedValue({
      data: { ...leadAtual, telefone: null, telefone_nao_disponivel: true },
      error: null
    });

    const result = await salvarFichaLead({
      leadId: "lead-1",
      form: { ...baseForm, telefone: "+351 912 345 678", telefone_nao_disponivel: false },
      user
    });

    expect(result.error).toBeNull();
    expect(updateLeadById).toHaveBeenCalledWith(
      "lead-1",
      expect.objectContaining({ telefone: "351912345678", telefone_nao_disponivel: false }),
      "empresa-1"
    );
  });

  test("normalizes a conflicting checked flag and phone to the consistent unavailable state", async () => {
    const result = await salvarFichaLead({
      leadId: "lead-1",
      form: { ...baseForm, telefone: "+351 912 345 678", telefone_nao_disponivel: true },
      user
    });

    expect(result.error).toBeNull();
    expect(updateLeadById).toHaveBeenCalledWith(
      "lead-1",
      expect.objectContaining({ telefone: null, telefone_nao_disponivel: true }),
      "empresa-1"
    );
    expect(fetchLeadByTelefoneExcludingId).not.toHaveBeenCalled();
  });

  test("loads a legacy null phone unchecked, then saves the explicit unavailable decision", async () => {
    const loaded = await carregarFichaLead("lead-1", user);

    expect(loaded.error).toBeNull();
    expect(loaded.form).toEqual(expect.objectContaining({ telefone: "", telefone_nao_disponivel: false }));

    const result = await salvarFichaLead({
      leadId: "lead-1",
      form: { ...loaded.form, telefone_nao_disponivel: true },
      user
    });

    expect(result.error).toBeNull();
    expect(updateLeadById).toHaveBeenCalledWith(
      "lead-1",
      expect.objectContaining({ telefone: null, telefone_nao_disponivel: true }),
      "empresa-1"
    );
  });

  test("keeps duplicate-phone validation for available phones and skips it when unavailable", async () => {
    fetchLeadByTelefoneExcludingId.mockResolvedValue({ data: { id: "lead-duplicate" }, error: null });

    const duplicateResult = await salvarFichaLead({
      leadId: "lead-1",
      form: { ...baseForm, telefone: "+351 912 345 678" },
      user
    });

    expect(duplicateResult.error).toMatchObject({ duplicatePhone: true });
    expect(updateLeadById).not.toHaveBeenCalled();

    fetchLeadByTelefoneExcludingId.mockClear();
    fetchLeadById.mockResolvedValue({
      data: { ...leadAtual, telefone: "351912345678", telefone_nao_disponivel: false },
      error: null
    });

    const unavailableResult = await salvarFichaLead({
      leadId: "lead-1",
      form: { ...baseForm, telefone: "", telefone_nao_disponivel: true },
      user
    });

    expect(unavailableResult.error).toBeNull();
    expect(fetchLeadByTelefoneExcludingId).not.toHaveBeenCalled();
    expect(updateLeadById).toHaveBeenCalledWith(
      "lead-1",
      expect.objectContaining({ telefone: null, telefone_nao_disponivel: true }),
      "empresa-1"
    );
  });

  test("creates leads without a phone with the explicit flag false", async () => {
    const result = await salvarLeadFluxo({
      nome: "Maria",
      telefone: null,
      tipo: "morno",
      origem: "Radar",
      observacao: "",
      user
    });

    expect(result.error).toBeNull();
    expect(supabase.rpc).toHaveBeenCalledWith(
      "create_lead_with_initial_assignment",
      expect.objectContaining({
        p_telefone: null,
        p_telefone_nao_disponivel: false
      })
    );
  });

  test("does not create a lead when a requested reminder has no time", async () => {
    const result = await salvarLeadFluxo({
      nome: "Maria", tipo: "morno", origem: "site", observacao: "",
      lembrete_ativo: true, lembrete_opcao: "personalizada", data_lembrete: "2026-12-23",
      hora_lembrete: "", user
    });
    expect(result.error.message).toMatch(/data e a hora/);
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  test("recovers all three permanent Cadastro fields from the Lead", async () => {
    fetchLeadById.mockResolvedValue({
      data: {
        ...leadAtual,
        imovel_interesse: "Apartamento T2",
        referencia_imovel: "REF-2026-10",
        tipo_cliente: "vendedor"
      },
      error: null
    });
    const result = await carregarFichaLead("lead-1", user);
    expect(result.error).toBeNull();
    expect(result.form).toEqual(expect.objectContaining({
      imovel_interesse: "Apartamento T2",
      referencia_imovel: "REF-2026-10",
      tipo_cliente: "vendedor"
    }));
  });

  test("saves and clears classification on lead edit", async () => {
    const classifiedForm = {
      ...baseForm,
      telefone: "",
      telefone_nao_disponivel: true,
      tipo_cliente: "comprador"
    };
    const classified = await salvarFichaLead({ leadId: "lead-1", form: classifiedForm, user });
    expect(classified.error).toBeNull();
    expect(updateLeadById).toHaveBeenCalledWith(
      "lead-1",
      expect.objectContaining({ tipo_cliente: "comprador" }),
      "empresa-1"
    );

    updateLeadById.mockClear();
    const cleared = await salvarFichaLead({
      leadId: "lead-1",
      form: { ...classifiedForm, tipo_cliente: "" },
      user
    });
    expect(cleared.error).toBeNull();
    expect(updateLeadById).toHaveBeenCalledWith(
      "lead-1",
      expect.objectContaining({ tipo_cliente: null }),
      "empresa-1"
    );
  });

  test("allows existing automatic and Fluxo lead creation without tipo_cliente", async () => {
    const result = await salvarLeadFluxo({
      nome: "Lead automática",
      telefone: null,
      tipo: "morno",
      origem: "Imovirtual",
      observacao: "",
      user
    });
    expect(result.error).toBeNull();
    expect(supabase.rpc).toHaveBeenCalledWith(
      "create_lead_with_initial_assignment",
      expect.objectContaining({
        p_audit_details: expect.objectContaining({
          payload: expect.objectContaining({ tipo_cliente: null })
        })
      })
    );
  });

  test("rejects an invalid tipo_cliente while preserving the 9-parameter RPC", async () => {
    const result = await salvarLeadFluxo({
      nome: "Lead inválida",
      telefone: null,
      tipo: "morno",
      origem: "site",
      observacao: "",
      tipo_cliente: "investidor",
      user
    });
    expect(result.error.message).toBe("Tipo de cliente inválido.");
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  test("returns the created lead ID when reminder creation fails", async () => {
    criarLeadLembrete.mockResolvedValue({ error: new Error("Falha no lembrete") });
    const result = await salvarLeadFluxo({
      nome: "Maria", tipo: "morno", origem: "site", observacao: "",
      lembrete_ativo: true, lembrete_opcao: "personalizada", data_lembrete: "2026-12-23",
      hora_lembrete: "15:00", user
    });
    expect(result.id).toBe("lead-created");
    expect(result.error.message).toBe("Falha no lembrete");
  });

  test("persists all Cadastro fields after creating the lead", async () => {
    const result = await salvarLeadFluxo({
      nome: "Ana Silva",
      telefone: null,
      telefone_nao_disponivel: true,
      tipo: "quente",
      origem: "site",
      observacao: "Acompanhar proprietária",
      status: "agendamento",
      data_visita: "2026-12-22",
      hora_visita: "14:30",
      local_visita: "Lisboa",
      status_visita: "confirmada",
      lembrete_ativo: true,
      data_lembrete: "2026-12-21",
      hora_lembrete: "09:00",
      lembrete_opcao: "personalizada",
      user
    });

    expect(result.error).toBeNull();
    expect(supabase.rpc).toHaveBeenCalledWith(
      "create_lead_with_initial_assignment",
      expect.objectContaining({
        p_nome: "Ana Silva",
        p_telefone: null,
        p_telefone_nao_disponivel: true,
        p_status: "agendamento"
      })
    );
    expect(updateLeadById).toHaveBeenCalledWith(
      "lead-created",
      expect.objectContaining({
        data_visita: "2026-12-22",
        hora_visita: "14:30",
        local_visita: "Lisboa",
        status_visita: "confirmada"
      }),
      "empresa-1"
    );
  });

  test("loads chronological individual Lead history with actors and cross-lead filtering", async () => {
    fetchLeadAuditHistory.mockResolvedValue({
      data: [
        {
          id: "audit-1",
          created_at: "2026-12-21T16:00:00.000Z",
          user_id: "user-1",
          entidade_id: "lead-created",
          metadata: {
            action: "editar_lead",
            details: {
              statusChanged: true,
              before: { status: "novo" },
              after: { status: "em_contacto" }
            }
          }
        },
        {
          id: "audit-2",
          created_at: "2026-12-21T15:00:00.000Z",
          user_id: "user-2",
          entidade_id: "lead-other",
          metadata: { action: "criar_lead" }
        }
      ],
      error: null
    });
    fetchAuditActorProfiles.mockResolvedValue({
      data: [
        { id: "user-1", auth_user_id: "auth-user-1", nome: "Ana", apelido: "Silva", email: "ana@osflow.pt" }
      ],
      error: null
    });

    const result = await carregarHistoricoLead({ leadId: "lead-created", user });

    expect(result.error).toBeNull();
    expect(result.data).toEqual([
      {
        id: "audit-1",
        created_at: "2026-12-21T16:00:00.000Z",
        descricao: "Estado alterado: Novo → Em contacto",
        responsavel: "Ana Silva"
      }
    ]);
  });

  test("preserves previous observations and records only the new text", async () => {
    fetchLeadById.mockResolvedValue({ data: { ...leadAtual, observacoes: "Primeira observação" }, error: null });
    const nova = "Nova observação ".repeat(80);
    const result = await salvarObservacaoLead("lead-1", nova, user);
    expect(result.error).toBeNull();
    expect(updateLeadById).toHaveBeenCalledWith("lead-1", expect.objectContaining({
      observacoes: `Primeira observação\n\n${nova}`
    }), "empresa-1");
    expect(auditMutation.mock.calls[0][2].metadata.observacao).toBe(nova);
  });

  test("renders complete history details, sorted and without assignment alert duplicates", async () => {
    const observacao = "Texto longo ".repeat(100);
    fetchLeadAuditHistory.mockResolvedValue({ data: [
      { id: "obs", created_at: "2026-12-20T10:00:00Z", entidade_id: "lead-1", metadata: { action: "adicionar_observacao_lead", observacao } },
      { id: "alert", created_at: "2026-12-22T10:00:00Z", entidade_id: "lead-1", metadata: { action: "lead.alert.created" } },
      { id: "reminder", created_at: "2026-12-21T10:00:00Z", entidade_id: "lead-1", metadata: { action: "criar_lembrete", after: { data_lembrete: "2026-12-23", hora_lembrete: "15:00:00", estado: "ativo", criado_por: "user-1" } } },
      { id: "edit", created_at: "2026-12-22T09:00:00Z", entidade_id: "lead-1", metadata: { action: "editar_lead", before: { status: "novo", origem: "site" }, after: { status: "em_contacto", origem: "placa" } } }
    ], error: null });
    fetchAuditActorProfiles.mockResolvedValue({ data: [{ id: "user-1", nome: "Ana", apelido: "Silva" }], error: null });
    const result = await carregarHistoricoLead({ leadId: "lead-1", user });
    expect(result.data.map((row) => row.id)).toEqual(["edit", "reminder", "obs"]);
    expect(result.data[0].descricao).toContain("Estado alterado: Novo → Em contacto");
    expect(result.data[0].descricao).toContain("Origem: site → placa");
    expect(result.data[1].descricao).toContain("Data prevista: 23/12/2026 às 15:00");
    expect(result.data[1].descricao).toContain("Responsável: Ana Silva");
    expect(result.data[2].descricao).toBe(`Observação: ${observacao.trim()}`);
  });

  describe("FichaLead phone checkbox", () => {
    function renderFicha(lead = leadAtual) {
      fetchLeadById.mockResolvedValue({ data: { ...lead }, error: null });

      return render(
        React.createElement(
          ThemeProvider,
          null,
          React.createElement(
            NavigationGuard,
            null,
            React.createElement(FichaLead, { leadId: "lead-1", user })
          )
        )
      );
    }

    test("shows an available phone with the checkbox unchecked", async () => {
      renderFicha({ ...leadAtual, telefone: "351912345678", telefone_nao_disponivel: false });

      await waitFor(() => expect(screen.getAllByRole("textbox")[0].value).toBe("351912345678"));
      expect(screen.getByRole("checkbox").checked).toBe(false);
      expect(screen.getAllByRole("textbox")[0].disabled).toBe(false);
    });

    test("clears and disables the phone when checked, then re-enables it when unchecked", async () => {
      renderFicha({ ...leadAtual, telefone: "351912345678", telefone_nao_disponivel: false });

      const phoneInput = await screen.findByDisplayValue("351912345678");
      const checkbox = screen.getByRole("checkbox");

      fireEvent.click(checkbox);
      expect(checkbox.checked).toBe(true);
      expect(phoneInput.value).toBe("");
      expect(phoneInput.disabled).toBe(true);

      fireEvent.click(checkbox);
      expect(checkbox.checked).toBe(false);
      expect(phoneInput.disabled).toBe(false);
      expect(phoneInput.value).toBe("");
    });

    test("allows saving without a phone when the checkbox is checked", async () => {
      renderFicha({ ...leadAtual, telefone: null, telefone_nao_disponivel: false });

      const checkbox = await screen.findByRole("checkbox");
      fireEvent.click(checkbox);
      fireEvent.click(screen.getByRole("button", { name: "Guardar alterações" }));

      await waitFor(() => expect(updateLeadById).toHaveBeenCalledWith(
        "lead-1",
        expect.objectContaining({ telefone: null, telefone_nao_disponivel: true }),
        "empresa-1"
      ));
    });

    test("adds a submitted observation as one individual history line without saving a cadastral edit", async () => {
      renderFicha();

      const observations = await screen.findByPlaceholderText("Escreva uma nova observação...");
      fireEvent.change(observations, { target: { value: "Contacto realizado às 17h" } });
      fireEvent.click(screen.getByRole("button", { name: "Guardar alterações" }));

      await waitFor(() => expect(updateLeadById).toHaveBeenCalledTimes(1));
      expect(updateLeadById).toHaveBeenCalledWith(
        "lead-1",
        expect.objectContaining({ observacoes: "Contacto realizado às 17h" }),
        "empresa-1"
      );
    });

    test("does not overwrite an observation when saving other lead changes together", async () => {
      renderFicha({ ...leadAtual, telefone_nao_disponivel: true, observacoes: "Observação anterior" });
      const observations = await screen.findByPlaceholderText("Escreva uma nova observação...");
      fireEvent.change(observations, { target: { value: "Nova observação" } });
      fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Maria Silva" } });
      fireEvent.click(screen.getByRole("button", { name: "Guardar alterações" }));
      await waitFor(() => expect(updateLeadById).toHaveBeenCalledTimes(2));
      expect(updateLeadById.mock.calls[0][1].observacoes).toBe("Observação anterior\n\nNova observação");
      expect(updateLeadById.mock.calls[1][1]).not.toHaveProperty("observacoes");
    });

    test("shows the individual Lead history in a table", async () => {
      fetchLeadAuditHistory.mockResolvedValue({
        data: [{
          id: "audit-1",
          created_at: "2026-12-21T16:00:00.000Z",
          user_id: "user-1",
          entidade_id: "lead-1",
          metadata: { action: "criar_lead" }
        }],
        error: null
      });
      fetchAuditActorProfiles.mockResolvedValue({
        data: [{ id: "user-1", auth_user_id: "auth-user-1", nome: "Ana", apelido: "Silva", email: "ana@osflow.pt" }],
        error: null
      });

      renderFicha();

      expect(await screen.findByText("Histórico da Lead")).toBeTruthy();
      expect(screen.queryByLabelText("Imóvel de interesse")).toBeNull();
      expect(screen.queryByLabelText("Referência do Imóvel")).toBeNull();
      expect(await screen.findByText("Lead criada")).toBeTruthy();
      expect(await screen.findByText("Ana Silva")).toBeTruthy();
      expect(screen.getByRole("columnheader", { name: "Data e hora" })).toBeTruthy();
      expect(screen.getByRole("columnheader", { name: "Descrição da ação" })).toBeTruthy();
      expect(screen.getByRole("columnheader", { name: "Responsável" })).toBeTruthy();
      const observationsLabel = screen.getByText("Observações");
      const historyTitle = screen.getByText("Histórico da Lead");
      expect(observationsLabel.compareDocumentPosition(historyTitle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    test("fills, changes and reopens the editable Tipo de cliente classification", async () => {
      const leadSemClassificacao = {
        ...leadAtual,
        telefone: null,
        telefone_nao_disponivel: true,
        tipo_cliente: null
      };
      const rendered = renderFicha(leadSemClassificacao);

      const tipoCliente = await screen.findByLabelText("Tipo de cliente");
      expect(tipoCliente.value).toBe("");

      fireEvent.change(tipoCliente, { target: { value: "comprador" } });
      fireEvent.click(screen.getByRole("button", { name: "Guardar alterações" }));
      await waitFor(() => expect(updateLeadById).toHaveBeenCalledWith(
        "lead-1",
        expect.objectContaining({ tipo_cliente: "comprador" }),
        "empresa-1"
      ));

      updateLeadById.mockClear();
      fetchLeadById.mockResolvedValue({
        data: { ...leadSemClassificacao, tipo_cliente: "comprador" },
        error: null
      });
      fireEvent.change(tipoCliente, { target: { value: "vendedor" } });
      fireEvent.click(screen.getByRole("button", { name: "Guardar alterações" }));
      await waitFor(() => expect(updateLeadById).toHaveBeenCalledWith(
        "lead-1",
        expect.objectContaining({ tipo_cliente: "vendedor" }),
        "empresa-1"
      ));

      rendered.unmount();
      fetchLeadById.mockResolvedValue({
        data: { ...leadSemClassificacao, tipo_cliente: "vendedor" },
        error: null
      });
      renderFicha({ ...leadSemClassificacao, tipo_cliente: "vendedor" });
      expect((await screen.findByLabelText("Tipo de cliente")).value).toBe("vendedor");
    });

    test("renders Cadastro through the existing FichaLead component", async () => {
      const onCreated = jest.fn();
      render(
        React.createElement(
          ThemeProvider,
          null,
          React.createElement(
            NavigationGuard,
            null,
            React.createElement(FichaLead, { mode: "create", user, onCreated })
          )
        )
      );

      expect(await screen.findByRole("heading", { name: "Cadastrar Lead" })).toBeTruthy();
      expect(screen.queryByText("Histórico de Lembretes")).toBeNull();
      fireEvent.change(screen.getByLabelText("Imóvel de interesse"), { target: { value: "T2 com garagem" } });
      fireEvent.change(screen.getByLabelText("Referência do Imóvel"), { target: { value: "ABC123" } });
      fireEvent.change(screen.getByLabelText("Tipo de cliente"), { target: { value: "comprador" } });

      const textInputs = await screen.findAllByRole("textbox");
      fireEvent.change(textInputs[1], { target: { value: "Ana Silva" } });
      fireEvent.click(screen.getByRole("checkbox"));
      fireEvent.click(screen.getByRole("button", { name: "Cadastrar Lead" }));

      await waitFor(() => expect(supabase.rpc).toHaveBeenCalledWith(
        "create_lead_with_initial_assignment",
        expect.objectContaining({
          p_nome: "Ana Silva",
          p_telefone: null,
          p_telefone_nao_disponivel: true,
          p_audit_details: expect.objectContaining({
            payload: expect.objectContaining({
              imovel_interesse: "T2 com garagem",
              referencia_imovel: "ABC123",
              tipo_cliente: "comprador"
            })
          })
        })
      ));
      await waitFor(() => expect(onCreated).toHaveBeenCalledWith("lead-created"));
    });

    test("blocks repeated Cadastro submissions and creates the lead only once", async () => {
      const onCreated = jest.fn();
      render(
        React.createElement(
          ThemeProvider,
          null,
          React.createElement(
            NavigationGuard,
            null,
            React.createElement(FichaLead, { mode: "create", user, onCreated })
          )
        )
      );

      const textInputs = await screen.findAllByRole("textbox");
      fireEvent.change(textInputs[1], { target: { value: "Lead única" } });
      fireEvent.change(screen.getByLabelText("Tipo de cliente"), { target: { value: "vendedor" } });
      const submit = screen.getByRole("button", { name: "Cadastrar Lead" });
      fireEvent.click(submit);
      fireEvent.click(submit);

      await waitFor(() => expect(supabase.rpc).toHaveBeenCalledTimes(1));
      expect(onCreated).toHaveBeenCalledTimes(1);
    });

    test("requires Tipo de cliente only in Cadastro", async () => {
      const onCreated = jest.fn();
      render(
        React.createElement(
          ThemeProvider,
          null,
          React.createElement(
            NavigationGuard,
            null,
            React.createElement(FichaLead, { mode: "create", user, onCreated })
          )
        )
      );

      const textInputs = await screen.findAllByRole("textbox");
      fireEvent.change(textInputs[1], { target: { value: "Lead sem tipo" } });
      fireEvent.click(screen.getByRole("button", { name: "Cadastrar Lead" }));

      await waitFor(() => expect(supabase.rpc).not.toHaveBeenCalled());
      expect(onCreated).not.toHaveBeenCalled();
    });
  });
});
