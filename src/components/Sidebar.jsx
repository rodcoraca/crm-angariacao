import { useEffect, useState } from "react";
import { useTheme } from "../theme/ThemeContext";
import SidebarLogo from "./SidebarLogo";
import SidebarToggle from "./SidebarToggle";
import SidebarItem from "./SidebarItem";
import SidebarGroup from "./SidebarGroup";
import SidebarLogout from "./SidebarLogout";
import { getRequiredPermission, hasPermission } from "../modules/auth/services";

export default function Sidebar({ initialActiveView = "home", setView, logout, collapsed, onToggle, perfil, onSelectLogsView }) {
  const theme = useTheme();
  const [activeView, setActiveView] = useState(initialActiveView);
  const [menuLeadsAberto, setMenuLeadsAberto] = useState(true);
  const [menuOperacaoAberto, setMenuOperacaoAberto] = useState(true);
  const [menuGestaoAberto, setMenuGestaoAberto] = useState(true);
  const [menuLogsAberto, setMenuLogsAberto] = useState(true);
  const [menuAdministracaoAberto, setMenuAdministracaoAberto] = useState(true);
  const [menuDocumentacaoAberto, setMenuDocumentacaoAberto] = useState(true);

  useEffect(() => {
    setActiveView(initialActiveView);
  }, [initialActiveView]);

  const podeVerRota = (viewKey) => {
    const requiredPermission = getRequiredPermission(viewKey);
    return hasPermission(perfil, requiredPermission);
  };

  const podeVerAdministracao = [
    "empresas_admin",
    "admin_docs_arquitetura",
    "admin_docs_banco_dados",
    "admin_docs_roadmap",
    "admin_docs_saas",
    "admin_docs_seguranca",
    "admin_docs_changelog"
  ].some((modulo) => podeVerRota(modulo));

  function handleSelectView(view) {
    setView(view);
  }

  function handleSelectLogsView(modo) {
    onSelectLogsView?.(modo);
  }

  function getMenuStyles(isActive) {
    const base = {
      ...btnMenu,
      background: isActive ? "#FFF4CE" : "transparent",
      border: "none",
      borderRadius: "8px",
      color: "#102A43",
      boxShadow: "none"
    };

    return {
      style: base,
      collapsedStyle: {
        ...base,
        ...btnMenuCollapsed
      }
    };
  }

  function getSubMenuStyle(isActive, nested = false) {
    const base = nested ? nestedSubBtn : subBtn;
    return {
      ...base,
      color: "#B84B12",
      background: isActive ? "#FFF4CE" : "transparent",
      borderRadius: "8px",
      border: "none",
      boxShadow: "none",
      padding: base.padding
    };
  }

  function getSectionStyles(isActive) {
    const menuStyles = getMenuStyles(isActive);
    return {
      style: {
        ...menuStyles.style,
        background: isActive ? "#FFF4CE" : "transparent",
        color: isActive ? "#102A43" : "#6B7C8D",
        fontSize: "11px",
        fontWeight: "700",
        letterSpacing: "0.08em",
        textTransform: "uppercase",
        padding: "8px 10px"
      },
      collapsedStyle: {
        ...menuStyles.collapsedStyle,
        fontSize: "11px"
      }
    };
  }

  return (
    <div style={{ ...sidebar, background: "#FFFFFF", borderRight: "1px solid #E8EEF3", ...(collapsed ? collapsedSidebar : {}) }}>
      <div style={{ ...topRow, ...(collapsed ? collapsedTopRow : {}) }}>
        <SidebarLogo
          collapsed={collapsed}
          logoBox={logoBox}
          logoExpanded={logoExpanded}
          logoImg={logoImg}
          logoMiniImg={logoMiniImg}
        />
        <SidebarToggle
          collapsed={collapsed}
          onToggle={onToggle}
          toggleBtn={{ ...toggleBtn, background: "#F8FAFC", border: "1px solid #E8EEF3", color: "#102A43" }}
        />
      </div>

      <div style={menuList}>
        {podeVerRota("home") ? (() => {
          const menuStyles = getMenuStyles(activeView === "home");
          return (
            <SidebarItem
              collapsed={collapsed}
              onClick={() => handleSelectView("home")}
              style={menuStyles.style}
              collapsedStyle={menuStyles.collapsedStyle}
            >
              {collapsed ? "I" : "Início"}
            </SidebarItem>
          );
        })() : null}

        {podeVerRota("radar") ? (
          (() => {
            const menuStyles = getMenuStyles(activeView === "radar");
            return (
              <>
                {/* Módulo descontinuado.
                    Funcionalidade absorvida pelo Radar.
                    Remoção física prevista após estabilização Beta. */}
                <SidebarItem collapsed={collapsed} onClick={() => handleSelectView("radar")} style={menuStyles.style} collapsedStyle={menuStyles.collapsedStyle}>{collapsed ? "R" : "Radar"}</SidebarItem>
              </>
            );
          })()
        ) : null}

        {podeVerRota('fluxo') ? (
          (() => {
            const menuStyles = getMenuStyles(activeView === "fluxo");
            return (
              <SidebarItem
                collapsed={collapsed}
                onClick={() => handleSelectView("fluxo")}
                style={menuStyles.style}
                collapsedStyle={menuStyles.collapsedStyle}
              >
                {collapsed ? "F" : "Fluxo"}
              </SidebarItem>
            );
          })()
        ) : null}

        {podeVerRota('cadastro') || podeVerRota('dashboard') || podeVerRota('quente') || podeVerRota('morno') || podeVerRota('frio') || podeVerRota('leads_acompanhamento') ? (
          <>
            {(() => {
              const isLeadsActive = ["cadastro", "dashboard", "quente", "morno", "frio", "leads_acompanhamento"].includes(activeView);
              const menuStyles = getSectionStyles(isLeadsActive);
              return (
                <SidebarItem
                  collapsed={collapsed}
                  onClick={() => setMenuLeadsAberto((v) => !v)}
                  style={menuStyles.style}
                  collapsedStyle={menuStyles.collapsedStyle}
                >
                  {collapsed ? "L" : `Leads ${menuLeadsAberto ? "▾" : "▸"}`}
                </SidebarItem>
              );
            })()}
            {menuLeadsAberto && !collapsed && (
              <div style={subMenu}>
                {podeVerRota('cadastro') ? <SidebarItem style={getSubMenuStyle(activeView === "cadastro")} onClick={() => handleSelectView("cadastro")}>Cadastro</SidebarItem> : null}
                {podeVerRota('dashboard') ? <SidebarItem style={getSubMenuStyle(activeView === "dashboard")} onClick={() => handleSelectView("dashboard")}>Todos</SidebarItem> : null}
                {podeVerRota('quente') ? <SidebarItem style={getSubMenuStyle(activeView === "quente")} onClick={() => handleSelectView("quente")}>Quentes</SidebarItem> : null}
                {podeVerRota('morno') ? <SidebarItem style={getSubMenuStyle(activeView === "morno")} onClick={() => handleSelectView("morno")}>Mornos</SidebarItem> : null}
                {podeVerRota('frio') ? <SidebarItem style={getSubMenuStyle(activeView === "frio")} onClick={() => handleSelectView("frio")}>Frios</SidebarItem> : null}
                {podeVerRota('leads_acompanhamento') ? <SidebarItem style={getSubMenuStyle(activeView === "leads_acompanhamento")} onClick={() => handleSelectView("leads_acompanhamento")}>Acompanhamento</SidebarItem> : null}
              </div>
            )}
          </>
        ) : null}

        {podeVerRota("estoque_np") ? (() => {
          const menuStyles = getMenuStyles(activeView === "estoque_np");
          return (
            <SidebarItem
              collapsed={collapsed}
              onClick={() => handleSelectView("estoque_np")}
              style={menuStyles.style}
              collapsedStyle={menuStyles.collapsedStyle}
            >
              {collapsed ? "N" : "Não Publicitados"}
            </SidebarItem>
          );
        })() : null}

        {podeVerRota("estoque_np_empreendimentos") ? (() => {
          const menuStyles = getMenuStyles(activeView === "estoque_np_empreendimentos");
          return (
            <SidebarItem
              collapsed={collapsed}
              onClick={() => handleSelectView("estoque_np_empreendimentos")}
              style={menuStyles.style}
              collapsedStyle={menuStyles.collapsedStyle}
            >
              {collapsed ? "E" : "Empreendimentos"}
            </SidebarItem>
          );
        })() : null}

        {podeVerRota("marketing") ? (() => {
          const menuStyles = getMenuStyles(activeView === "marketing");
          return (
            <SidebarItem
              collapsed={collapsed}
              onClick={() => handleSelectView("marketing")}
              style={menuStyles.style}
              collapsedStyle={menuStyles.collapsedStyle}
            >
              {collapsed ? "MKT" : "Marketing"}
            </SidebarItem>
          );
        })() : null}

        {podeVerRota('mensagens') ? (
          (() => {
            const menuStyles = getMenuStyles(activeView === "mensagens");
            return (
              <SidebarItem
                collapsed={collapsed}
                onClick={() => handleSelectView("mensagens")}
                style={menuStyles.style}
                collapsedStyle={menuStyles.collapsedStyle}
              >
                {collapsed ? "M" : "Mensagens"}
              </SidebarItem>
            );
          })()
        ) : null}

        {(podeVerRota('servicos') || podeVerRota('plantoes') || podeVerRota('relatorios')) ? (
          <>
            {(() => {
              const isOperacoesAtiva = ["servicos", "plantoes", "relatorios"].includes(activeView);
              const menuStyles = getSectionStyles(isOperacoesAtiva);
              return (
                <SidebarItem
                  collapsed={collapsed}
                  onClick={() => setMenuOperacaoAberto((v) => !v)}
                  style={menuStyles.style}
                  collapsedStyle={menuStyles.collapsedStyle}
                >
                  {collapsed ? "O" : `Operação ${menuOperacaoAberto ? "▾" : "▸"}`}
                </SidebarItem>
              );
            })()}
            {menuOperacaoAberto && !collapsed && (
              <div style={subMenu}>
                {podeVerRota('servicos') ? <SidebarItem style={getSubMenuStyle(activeView === "servicos")} onClick={() => handleSelectView("servicos")}>Serviços</SidebarItem> : null}
                {podeVerRota('plantoes') ? <SidebarItem style={getSubMenuStyle(activeView === "plantoes")} onClick={() => handleSelectView("plantoes")}>Plantões</SidebarItem> : null}
                {podeVerRota('relatorios') ? <SidebarItem style={getSubMenuStyle(activeView === "relatorios")} onClick={() => handleSelectView("relatorios")}>Relatórios</SidebarItem> : null}
              </div>
            )}
          </>
        ) : null}

        {podeVerRota('comissoes') ? (
          (() => {
            const menuStyles = getMenuStyles(activeView === "comissoes");
            return (
              <SidebarItem
                collapsed={collapsed}
                onClick={() => handleSelectView("comissoes")}
                style={menuStyles.style}
                collapsedStyle={menuStyles.collapsedStyle}
              >
                {collapsed ? "C" : "Comissões"}
              </SidebarItem>
            );
          })()
        ) : null}

        {podeVerAdministracao ? (
          <>
            {(() => {
              const isAdministracaoActive = [
                "empresas_admin",
                "admin_documentacao",
                "admin_docs_arquitetura",
                "admin_docs_banco_dados",
                "admin_docs_roadmap",
                "admin_docs_saas",
                "admin_docs_seguranca",
                "admin_docs_changelog"
              ].includes(activeView);
              const menuStyles = getSectionStyles(isAdministracaoActive);
              return (
                <SidebarItem
                  collapsed={collapsed}
                  onClick={() => setMenuAdministracaoAberto((v) => !v)}
                  style={menuStyles.style}
                  collapsedStyle={menuStyles.collapsedStyle}
                >
                  {collapsed ? "A" : `Administração ${menuAdministracaoAberto ? "▾" : "▸"}`}
                </SidebarItem>
              );
            })()}

            {menuAdministracaoAberto && !collapsed && (
              <div style={subMenu}>
                {podeVerRota("empresas_admin") ? <SidebarItem style={getSubMenuStyle(activeView === "empresas_admin")} onClick={() => handleSelectView("empresas_admin")}>Empresas</SidebarItem> : null}
                <SidebarItem style={getSubMenuStyle(activeView.startsWith("admin_docs_"))} onClick={() => setMenuDocumentacaoAberto((v) => !v)}>
                  Documentos {menuDocumentacaoAberto ? "▾" : "▸"}
                </SidebarItem>

                {menuDocumentacaoAberto ? (
                  <div style={nestedSubMenu}>
                    {podeVerRota("admin_docs_arquitetura") ? <SidebarItem style={getSubMenuStyle(activeView === "admin_docs_arquitetura", true)} onClick={() => handleSelectView("admin_docs_arquitetura")}>Arquitetura</SidebarItem> : null}
                    {podeVerRota("admin_docs_banco_dados") ? <SidebarItem style={getSubMenuStyle(activeView === "admin_docs_banco_dados", true)} onClick={() => handleSelectView("admin_docs_banco_dados")}>Banco de Dados</SidebarItem> : null}
                    {podeVerRota("admin_docs_roadmap") ? <SidebarItem style={getSubMenuStyle(activeView === "admin_docs_roadmap", true)} onClick={() => handleSelectView("admin_docs_roadmap")}>Roadmap</SidebarItem> : null}
                    {podeVerRota("admin_docs_saas") ? <SidebarItem style={getSubMenuStyle(activeView === "admin_docs_saas", true)} onClick={() => handleSelectView("admin_docs_saas")}>SaaS</SidebarItem> : null}
                    {podeVerRota("admin_docs_seguranca") ? <SidebarItem style={getSubMenuStyle(activeView === "admin_docs_seguranca", true)} onClick={() => handleSelectView("admin_docs_seguranca")}>Segurança</SidebarItem> : null}
                    {podeVerRota("admin_docs_changelog") ? <SidebarItem style={getSubMenuStyle(activeView === "admin_docs_changelog", true)} onClick={() => handleSelectView("admin_docs_changelog")}>Changelog</SidebarItem> : null}
                  </div>
                ) : null}
              </div>
            )}
          </>
        ) : null}

        {(podeVerRota('usuarios') || podeVerRota('logs')) && (
          <>
            {(() => {
              const isGestaoActive = ["usuarios", "logs"].includes(activeView);
              const menuStyles = getSectionStyles(isGestaoActive);
              return (
                <SidebarItem
                  collapsed={collapsed}
                  onClick={() => setMenuGestaoAberto((v) => !v)}
                  style={menuStyles.style}
                  collapsedStyle={menuStyles.collapsedStyle}
                >
                  {collapsed ? "G" : `Gestão ${menuGestaoAberto ? "▾" : "▸"}`}
                </SidebarItem>
              );
            })()}
            {menuGestaoAberto && !collapsed && (
              <div style={subMenu}>
                {podeVerRota('usuarios') ? <SidebarItem style={getSubMenuStyle(activeView === "usuarios")} onClick={() => handleSelectView("usuarios")}>Utilizadores</SidebarItem> : null}
                {podeVerRota('logs') ? (
                  <>
                    <SidebarItem style={getSubMenuStyle(activeView === "logs")} onClick={() => setMenuLogsAberto((v) => !v)}>
                      Auditoria {menuLogsAberto ? "▾" : "▸"}
                    </SidebarItem>
                    {menuLogsAberto ? (
                      <div style={nestedSubMenu}>
                        <SidebarItem style={getSubMenuStyle(activeView === "logs", true)} onClick={() => handleSelectLogsView('geral')}>Lista de auditoria</SidebarItem>
                        <SidebarItem style={getSubMenuStyle(activeView === "logs", true)} onClick={() => handleSelectLogsView('utilizadores')}>Por utilizador</SidebarItem>
                      </div>
                    ) : null}
                  </>
                ) : null}
              </div>
            )}
          </>
        )}
      </div>

      <SidebarLogout
        collapsed={collapsed}
        onClick={logout}
        style={{ ...btnLogout, background: theme.colors.danger }}
        collapsedStyle={{ ...btnLogout, ...btnLogoutCollapsed, background: theme.colors.danger }}
      />
    </div>
  );
}

const sidebar = {
  width: "230px",
  padding: "16px",
  boxSizing: "border-box",
  display: "flex",
  flexDirection: "column",
  gap: "12px",
  transition: "width 0.2s ease",
  minHeight: "100vh"
};

const collapsedSidebar = {
  width: "72px"
};

const topRow = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  marginBottom: "8px"
};

const collapsedTopRow = {
  flexDirection: "column",
  justifyContent: "center",
  gap: "8px"
};

const logoBox = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  minHeight: "56px",
  minWidth: "56px",
  flex: 1
};

const logoExpanded = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  width: "100%"
};

const logoImg = {
  width: "84px",
  height: "84px",
  objectFit: "contain"
};

const logoMiniImg = {
  width: "44px",
  height: "44px",
  objectFit: "contain"
};

const toggleBtn = {
  borderRadius: "6px",
  cursor: "pointer",
  padding: "6px 8px"
};

const menuList = {
  display: "flex",
  flexDirection: "column",
  gap: "6px"
};

const btnMenu = {
  padding: "10px 12px",
  borderRadius: "8px",
  cursor: "pointer",
  textAlign: "left",
  fontWeight: "600",
  fontSize: "13px",
  boxShadow: "none"
};

const btnMenuCollapsed = {
  textAlign: "center",
  padding: "10px 6px",
  fontSize: "14px",
  fontWeight: "700"
};

const subMenu = {
  display: "flex",
  flexDirection: "column",
  gap: "2px",
  paddingLeft: "12px"
};

const subBtn = {
  border: "none",
  background: "transparent",
  textAlign: "left",
  cursor: "pointer",
  padding: "7px 10px",
  fontSize: "13px",
  fontWeight: "500"
};

const nestedSubMenu = {
  display: "flex",
  flexDirection: "column",
  gap: "2px",
  paddingLeft: "8px"
};

const nestedSubBtn = {
  border: "none",
  background: "transparent",
  textAlign: "left",
  cursor: "pointer",
  padding: "6px 10px",
  fontSize: "12px",
  fontWeight: "500"
};

const btnLogout = {
  marginTop: "auto",
  color: "white",
  border: "none",
  padding: "10px 12px",
  borderRadius: "8px",
  cursor: "pointer",
  fontWeight: "700"
};

const btnLogoutCollapsed = {
  padding: "10px 6px",
  fontSize: "14px",
  fontWeight: "700"
};
