import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { ThemeProvider } from "../theme/ThemeContext";
import Sidebar from "./Sidebar";

describe("Sidebar - Cadastro de Leads", () => {
  it("apresenta Cadastro acima de Todos e navega para a vista", () => {
    const setView = jest.fn();
    render(
      <ThemeProvider>
        <Sidebar
          initialActiveView="cadastro"
          setView={setView}
          logout={jest.fn()}
          collapsed={false}
          onToggle={jest.fn()}
          perfil={{ permissoes: { "crm.create": true, "dashboard.view": true } }}
        />
      </ThemeProvider>
    );

    const cadastro = screen.getByRole("button", { name: "Cadastro" });
    const todos = screen.getByRole("button", { name: "Todos" });
    expect(cadastro.compareDocumentPosition(todos) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    fireEvent.click(cadastro);
    expect(setView).toHaveBeenCalledWith("cadastro");
  });

  it("oculta Cadastro sem crm.create", () => {
    render(
      <ThemeProvider>
        <Sidebar
          initialActiveView="dashboard"
          setView={jest.fn()}
          logout={jest.fn()}
          collapsed={false}
          onToggle={jest.fn()}
          perfil={{ permissoes: { "dashboard.view": true } }}
        />
      </ThemeProvider>
    );

    expect(screen.queryByRole("button", { name: "Cadastro" })).not.toBeInTheDocument();
  });
});

function renderSidebar(initialActiveView = "estoque_np", permissions = { "inventory.view": true, "empreendimentos.view": true }) {
  return render(
    <ThemeProvider>
      <Sidebar
        initialActiveView={initialActiveView}
        setView={jest.fn()}
        logout={jest.fn()}
        collapsed={false}
        onToggle={jest.fn()}
        perfil={{ permissoes: permissions }}
      />
    </ThemeProvider>
  );
}

describe("Sidebar - Marketing", () => {
  it("apresenta Marketing apenas com marketing.view", () => {
    renderSidebar("home", { "marketing.view": true });
    expect(screen.getByRole("button", { name: "Marketing" })).toBeInTheDocument();
  });

  it("oculta Marketing sem marketing.view", () => {
    renderSidebar("home", { "crm.view": true });
    expect(screen.queryByRole("button", { name: "Marketing" })).not.toBeInTheDocument();
  });

  it("navega para a vista marketing", () => {
    const setView = jest.fn();
    render(
      <ThemeProvider>
        <Sidebar
          initialActiveView="home"
          setView={setView}
          logout={jest.fn()}
          collapsed={false}
          onToggle={jest.fn()}
          perfil={{ permissoes: { "marketing.view": true } }}
        />
      </ThemeProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: "Marketing" }));
    expect(setView).toHaveBeenCalledWith("marketing");
  });
});

describe("Sidebar - carteira imobiliária", () => {
  it("apresenta Não Publicitados e Empreendimentos como itens independentes", () => {
    renderSidebar();

    expect(screen.getByRole("button", { name: "Não Publicitados" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Empreendimentos" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Não Publicitados .*▾/ })).not.toBeInTheDocument();
  });

  it("mostra apenas Não Publicitados quando existe apenas inventory.view", () => {
    renderSidebar("estoque_np", { "inventory.view": true });

    expect(screen.getByRole("button", { name: "Não Publicitados" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Empreendimentos" })).not.toBeInTheDocument();
  });

  it("mostra apenas Empreendimentos quando existe apenas empreendimentos.view", () => {
    renderSidebar("estoque_np_empreendimentos", { "empreendimentos.view": true });

    expect(screen.queryByRole("button", { name: "Não Publicitados" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Empreendimentos" })).toBeInTheDocument();
  });

  it("navega cada item para a vista correspondente e acompanha a vista ativa", () => {
    const setView = jest.fn();
    const { rerender } = render(
      <ThemeProvider>
        <Sidebar
          initialActiveView="estoque_np"
          setView={setView}
          logout={jest.fn()}
          collapsed={false}
          onToggle={jest.fn()}
          perfil={{ permissoes: { "inventory.view": true, "empreendimentos.view": true } }}
        />
      </ThemeProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: "Não Publicitados" }));
    fireEvent.click(screen.getByRole("button", { name: "Empreendimentos" }));

    expect(setView).toHaveBeenNthCalledWith(1, "estoque_np");
    expect(setView).toHaveBeenNthCalledWith(2, "estoque_np_empreendimentos");

    rerender(
      <ThemeProvider>
        <Sidebar
          initialActiveView="estoque_np_empreendimentos"
          setView={setView}
          logout={jest.fn()}
          collapsed={false}
          onToggle={jest.fn()}
          perfil={{ permissoes: { "inventory.view": true, "empreendimentos.view": true } }}
        />
      </ThemeProvider>
    );

    expect(screen.getByRole("button", { name: "Empreendimentos" })).toHaveStyle({
      background: "#FFF4CE",
      borderRadius: "8px",
      boxShadow: "none"
    });
    expect(screen.getByRole("button", { name: "Não Publicitados" })).not.toHaveStyle({
      background: "#FFF4CE"
    });
  });
});
