import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import LegalPage, { getLegalRoute } from "./LegalPage";

function resetDocumentMetadata() {
  document.title = "";
  document.documentElement.removeAttribute("lang");
  document
    .querySelectorAll('meta[name="description"], meta[property^="og:"], meta[name^="twitter:"], link[rel="canonical"], link[rel="alternate"]')
    .forEach((element) => element.remove());
}

describe("LegalPage routes", () => {
  beforeEach(resetDocumentMetadata);
  afterEach(resetDocumentMetadata);

  test("detects all six public legal routes", () => {
    expect(getLegalRoute("/privacidade")).toEqual({ document: "privacy", language: "pt" });
    expect(getLegalRoute("/en/privacy")).toEqual({ document: "privacy", language: "en" });
    expect(getLegalRoute("/termos")).toEqual({ document: "terms", language: "pt" });
    expect(getLegalRoute("/en/terms")).toEqual({ document: "terms", language: "en" });
    expect(getLegalRoute("/eliminacao-de-dados")).toEqual({ document: "deletion", language: "pt" });
    expect(getLegalRoute("/en/data-deletion")).toEqual({ document: "deletion", language: "en" });
    expect(getLegalRoute("/Privacidade/")).toEqual({ document: "privacy", language: "pt" });
    expect(getLegalRoute("/en/privacy/?utm=1")).toEqual({ document: "privacy", language: "en" });
    expect(getLegalRoute("/privacidade-extra")).toBeNull();
    expect(getLegalRoute("/en/terms/campaign")).toBeNull();
  });

  test("renders the Portuguese privacy policy with all 16 sections", () => {
    render(<LegalPage document="privacy" language="pt" />);

    expect(screen.getByRole("heading", { level: 1, name: "Política de Privacidade" })).toBeInTheDocument();
    expect(screen.getByText("Estado: versão institucional em preparação")).toBeInTheDocument();
    expect(document.querySelectorAll("article.legal-document .legal-section")).toHaveLength(16);
    expect(screen.getByRole("link", { name: "EN" })).toHaveAttribute("href", "/en/privacy");
    expect(document.documentElement).toHaveAttribute("lang", "pt-PT");
    expect(screen.getByRole("link", { name: "Privacidade" })).toHaveAttribute("href", "/privacidade");
  });

  test("renders the English terms policy and updates document metadata", () => {
    render(<LegalPage document="terms" language="en" />);

    expect(screen.getByRole("heading", { level: 1, name: "Terms of Use" })).toBeInTheDocument();
    expect(document.querySelectorAll("article.legal-document .legal-section")).toHaveLength(17);
    expect(document.documentElement).toHaveAttribute("lang", "en");
    expect(document.title).toBe("Terms of Use | OSFlow");
    expect(document.querySelector('link[rel="canonical"]')).toHaveAttribute("href", "https://osflow.pt/en/terms");
    expect(document.querySelector('link[rel="alternate"][hreflang="pt"]')).toHaveAttribute("href", "https://osflow.pt/termos");
    expect(document.querySelector('link[rel="alternate"][hreflang="en"]')).toHaveAttribute("href", "https://osflow.pt/en/terms");
    expect(document.querySelector('link[rel="alternate"][hreflang="x-default"]')).toHaveAttribute("href", "https://osflow.pt/termos");
    expect(document.querySelector('meta[property="og:locale"]')).toHaveAttribute("content", "en_GB");
    expect(screen.getByRole("link", { name: "Terms" })).toHaveAttribute("href", "/en/terms");
    expect(screen.getByRole("link", { name: "Data deletion" })).toHaveAttribute("href", "/en/data-deletion");
  });

  test("renders the deletion request page with transparent limitations", () => {
    render(<LegalPage document="deletion" language="en" />);

    expect(screen.getByRole("heading", { level: 1, name: "Data Deletion" })).toBeInTheDocument();
    expect(screen.getAllByText("privacy@osflow.pt").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("link", { name: "privacy@osflow.pt" }).length).toBeGreaterThan(0);
    expect(screen.getByText(/does not constitute a Meta User Data Deletion endpoint/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "PT" })).toHaveAttribute("href", "/eliminacao-de-dados");
  });
});
