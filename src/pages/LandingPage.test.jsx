import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import LandingPage from "./LandingPage";
import { supabase } from "../supabase";

jest.mock("../supabase", () => ({
  supabase: { functions: { invoke: jest.fn() } },
}));

function fillForm() {
  fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Ana" } });
  fireEvent.change(screen.getByLabelText("Empresa"), { target: { value: "Empresa" } });
  fireEvent.change(screen.getByLabelText("Telefone"), { target: { value: "912345678" } });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ana@example.com" } });
  fireEvent.change(screen.getByLabelText("Nº Consultores"), { target: { value: "2" } });
}

function submitForm() {
  fireEvent.submit(screen.getByLabelText("Nome").closest("form"));
}

describe("rastreamento do pedido de demonstração", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    delete window.dataLayer;
  });

  afterEach(() => {
    delete window.dataLayer;
  });

  test("envia apenas o evento esperado após a confirmação de sucesso", async () => {
    let resolveRequest;
    supabase.functions.invoke.mockReturnValue(new Promise((resolve) => {
      resolveRequest = resolve;
    }));
    const previousEvent = { event: "existing" };
    window.dataLayer = [previousEvent];
    render(<LandingPage />);
    fillForm();
    submitForm();

    expect(window.dataLayer).toEqual([previousEvent]);
    await act(async () => {
      resolveRequest({ data: { success: true }, error: null });
    });

    expect(window.dataLayer).toEqual([
      previousEvent,
      {
        event: "generate_lead",
        form_name: "pedido_demonstracao",
        form_location: "osflow_website",
      },
    ]);
    expect(screen.getByLabelText("Nome").value).toBe("");
  });

  test("inicializa o dataLayer quando ainda não existe", async () => {
    supabase.functions.invoke.mockResolvedValue({ data: { success: true }, error: null });
    render(<LandingPage />);
    fillForm();
    submitForm();

    await waitFor(() => expect(window.dataLayer).toEqual([{
      event: "generate_lead",
      form_name: "pedido_demonstracao",
      form_location: "osflow_website",
    }]));
  });

  test("não envia evento para formulário inválido", () => {
    render(<LandingPage />);
    submitForm();

    expect(supabase.functions.invoke).not.toHaveBeenCalled();
    expect(window.dataLayer).toBeUndefined();
  });

  test.each([
    ["erro da função", { data: null, error: { message: "Erro da função" } }],
    ["resposta sem sucesso", { data: { success: false, message: "Pedido recusado" }, error: null }],
  ])("não envia evento em caso de %s", async (description, response) => {
    supabase.functions.invoke.mockResolvedValue(response);
    render(<LandingPage />);
    fillForm();
    submitForm();

    await screen.findByText(response.error?.message || response.data.message);
    expect(window.dataLayer).toBeUndefined();
    expect(screen.getByLabelText("Nome").value).toBe("Ana");
  });
});
