import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { ThemeProvider } from "../theme/ThemeContext";
import { AuthProvider } from "../modules/auth/context";
import Marketing from "./Marketing";

function renderMarketing(permissoes) {
  return render(
    <ThemeProvider>
      <AuthProvider value={{
        user: { id: "auth-user" },
        perfil: { empresa_id: "empresa-1", permissoes },
        activeCompanyId: "empresa-1"
      }}>
        <Marketing />
      </AuthProvider>
    </ThemeProvider>
  );
}

describe("Marketing", () => {
  it("apresenta a navegação interna disponível pelas permissões", () => {
    renderMarketing({
      "marketing.view": true,
      "marketing.platforms.view": true,
      "marketing.campaigns.view": true
    });

    expect(screen.getByRole("heading", { name: "Marketing" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Visão Geral" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Plataformas" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Campanhas" })).toBeInTheDocument();
  });

  it("prepara Meta Ads como plataforma sem ligação ativa", () => {
    renderMarketing({
      "marketing.view": true,
      "marketing.platforms.view": true
    });

    fireEvent.click(screen.getByRole("button", { name: "Plataformas" }));

    expect(screen.getByText("Meta Ads")).toBeInTheDocument();
    expect(screen.getByText("Não ligada")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Conectar Meta" })).toBeDisabled();
  });

  it("apresenta estados vazios sem dados fictícios", () => {
    renderMarketing({
      "marketing.view": true,
      "marketing.leads.view": true
    });

    fireEvent.click(screen.getByRole("button", { name: "Leads de Marketing" }));
    expect(screen.getByText("Sem leads de Marketing")).toBeInTheDocument();
  });
});
