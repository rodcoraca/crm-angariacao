import { useMemo, useState } from "react";
import { useTheme } from "../theme/ThemeContext";
import Card from "../components/ui/Card";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import { usePermissions } from "../modules/auth/hooks";
import { supabase } from "../supabase";

const TABS = [
  { id: "overview", label: "Visão Geral", permission: "marketing.view" },
  { id: "platforms", label: "Plataformas", permission: "marketing.platforms.view" },
  { id: "leads", label: "Leads de Marketing", permission: "marketing.leads.view" },
  { id: "campaigns", label: "Campanhas", permission: "marketing.campaigns.view" },
  { id: "performance", label: "Desempenho", permission: "marketing.performance.view" }
];

function EmptyState({ title, description, actionLabel }) {
  const theme = useTheme();

  return (
    <Card style={{ display: "grid", gap: theme.spacing.sm, minHeight: "160px", alignContent: "center", textAlign: "center" }}>
      <h2 style={{ margin: 0, fontSize: "1.05rem" }}>{title}</h2>
      <p style={{ margin: 0, color: theme.colors.muted, lineHeight: 1.5 }}>{description}</p>
      {actionLabel ? (
        <span style={{ color: theme.colors.muted, fontSize: "0.85rem" }}>{actionLabel}</span>
      ) : null}
    </Card>
  );
}

export default function Marketing() {
  const theme = useTheme();
  const { can } = usePermissions();
  const [startingMetaOAuth, setStartingMetaOAuth] = useState(false);
  const availableTabs = useMemo(
    () => TABS.filter((tab) => can(tab.permission)),
    [can]
  );
  const [activeTab, setActiveTab] = useState(() => availableTabs[0]?.id || "overview");

  const visibleTab = availableTabs.some((tab) => tab.id === activeTab)
    ? activeTab
    : availableTabs[0]?.id;

  const styles = {
    page: { display: "grid", gap: theme.spacing.lg, minWidth: 0 },
    header: {
      display: "grid",
      gap: theme.spacing.sm
    },
    title: {
      margin: 0,
      fontSize: "1.9rem",
      lineHeight: 1.1,
      color: theme.colors.text
    },
    subtitle: {
      margin: 0,
      color: theme.colors.muted,
      lineHeight: 1.5,
      maxWidth: "72ch"
    },
    tabs: {
      display: "flex",
      gap: theme.spacing.xs,
      flexWrap: "wrap",
      borderBottom: `1px solid ${theme.colors.border}`,
      paddingBottom: theme.spacing.sm
    },
    tab: {
      border: `1px solid ${theme.colors.border}`,
      borderRadius: theme.borderRadius.pill,
      background: theme.colors.surface,
      color: theme.colors.text,
      cursor: "pointer",
      padding: "8px 12px",
      minHeight: "36px",
      fontWeight: 700
    },
    activeTab: {
      background: theme.colors.primary,
      border: `1px solid ${theme.colors.primary}`,
      color: theme.colors.textLight
    },
    grid: {
      display: "grid",
      gap: theme.spacing.md,
      gridTemplateColumns: "repeat(auto-fit, minmax(min(220px, 100%), 1fr))"
    },
    platformCard: {
      display: "grid",
      gap: theme.spacing.sm,
      minHeight: "190px",
      alignContent: "space-between"
    }
  };

  function renderContent() {
    if (!visibleTab) {
      return (
        <EmptyState
          title="Sem áreas disponíveis"
          description="Não existem áreas de Marketing atribuídas a este utilizador."
        />
      );
    }

    if (visibleTab === "platforms") {
      return (
        <div style={styles.grid}>
          <Card style={styles.platformCard}>
            <div style={{ display: "grid", gap: theme.spacing.sm }}>
              <Badge variant="neutral" style={{ width: "fit-content" }}>Meta Ads</Badge>
              <h2 style={{ margin: 0, fontSize: "1.05rem" }}>Facebook e Instagram Lead Ads</h2>
              <p style={{ margin: 0, color: theme.colors.muted, lineHeight: 1.5 }}>
                Conecte uma conta Meta para disponibilizar páginas e formulários Lead Ads.
              </p>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: theme.spacing.sm, flexWrap: "wrap" }}>
              <Badge variant="neutral">Não ligada</Badge>
              <Button
                variant="primary"
                size="sm"
                disabled={!can("marketing.platforms.create") || startingMetaOAuth}
                onClick={async () => {
                  setStartingMetaOAuth(true);
                  try {
                    const { data: sessionData } = await supabase.auth.getSession();
                    const accessToken = sessionData?.session?.access_token || "";
                    if (!accessToken) return;

                    const { data, error } = await supabase.functions.invoke(
                      "meta-oauth-start",
                      {
                        body: {},
                        headers: {
                          Authorization: `Bearer ${accessToken}`
                        }
                      }
                    );
                    if (!error && data?.authorizationUrl) {
                      window.location.assign(data.authorizationUrl);
                    }
                  } finally {
                    setStartingMetaOAuth(false);
                  }
                }}
              >
                {startingMetaOAuth ? "A iniciar..." : "Conectar Meta"}
              </Button>
            </div>
          </Card>
        </div>
      );
    }

    if (visibleTab === "overview") {
      return (
        <EmptyState
          title="Sem atividade registada"
          description="A visão geral ficará disponível quando existirem dados reais de campanhas e integrações."
        />
      );
    }

    if (visibleTab === "leads") {
      return (
        <EmptyState
          title="Sem leads de Marketing"
          description="As leads captadas por campanhas aparecerão aqui sem duplicar a gestão comercial do CRM."
        />
      );
    }

    if (visibleTab === "campaigns") {
      return (
        <EmptyState
          title="Campanhas ainda indisponíveis"
          description="Esta área será preenchida após a ligação e sincronização com uma plataforma externa."
        />
      );
    }

    return (
      <EmptyState
        title="Sem indicadores disponíveis"
        description="Os indicadores serão apresentados apenas quando existirem dados reais sustentados pelas integrações."
      />
    );
  }

  return (
    <main style={styles.page}>
      <Card style={styles.header}>
        <Badge variant="primary" style={{ width: "fit-content" }}>Módulo independente</Badge>
        <h1 style={styles.title}>Marketing</h1>
        <p style={styles.subtitle}>
          Gestão central das plataformas de aquisição, campanhas e contexto das leads captadas.
        </p>
      </Card>

      {availableTabs.length > 0 ? (
        <nav aria-label="Navegação interna do Marketing" style={styles.tabs}>
          {availableTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-current={visibleTab === tab.id ? "page" : undefined}
              style={{ ...styles.tab, ...(visibleTab === tab.id ? styles.activeTab : {}) }}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      ) : null}

      {renderContent()}
    </main>
  );
}
