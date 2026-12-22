import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../../../supabase";
import { applyEmpresaScope, resolveEmpresaId } from "../../../utils/empresaScope";
import { carregarLeadsDashboard } from "../services/leadsService";
import {
  construirCsvLeads,
  formatarDataDashboard
} from "../viewmodels/leadsViewModel";
import { resolverNomeAgente } from "../services/agentService";
import {
  DEFAULT_DASHBOARD_FILTERS,
  readDashboardFilters,
  writeDashboardFilters
} from "../utils/dashboardState";

function resolveDashboardStorageScope(user) {
  const empresaId = user?.empresa_id || user?.user_metadata?.empresa_id || "empresa";
  const userId = user?.id || user?.perfil_id || user?.auth_user_id || "usuario";

  return {
    empresaId: String(empresaId || "empresa"),
    userId: String(userId || "usuario")
  };
}

export function useDashboardLeads({ onAbrirLead, theme, user }) {
  const storageScope = useMemo(() => resolveDashboardStorageScope(user), [user]);
  const [leads, setLeads] = useState([]);
  const [opcoesUtilizador, setOpcoesUtilizador] = useState([]);
  const [agentes, setAgentes] = useState([]);
  const [leadSelecionado, setLeadSelecionado] = useState(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [filtros, setFiltros] = useState(() => ({
    ...DEFAULT_DASHBOARD_FILTERS,
    ...readDashboardFilters(storageScope)
  }));

  useEffect(() => {
    const restored = readDashboardFilters(storageScope);
    setPage(1);
    setFiltros((prev) => {
      const next = { ...DEFAULT_DASHBOARD_FILTERS, ...restored };
      if (
        prev.busca === next.busca &&
        prev.filtroTipo === next.filtroTipo &&
        prev.filtroStatus === next.filtroStatus &&
        prev.filtroUtilizador === next.filtroUtilizador
      ) {
        return prev;
      }

      return next;
    });
  }, [storageScope]);

  const setFiltroTipo = (value) => {
    setPage(1);
    setFiltros((prev) => ({ ...prev, filtroTipo: value }));
  };
  const setFiltroStatus = (value) => {
    setPage(1);
    setFiltros((prev) => ({ ...prev, filtroStatus: value }));
  };
  const setFiltroUtilizador = (value) => {
    setPage(1);
    setFiltros((prev) => ({ ...prev, filtroUtilizador: value }));
  };
  const setBusca = (value) => {
    setPage(1);
    setFiltros((prev) => ({ ...prev, busca: value }));
  };

  const { busca, filtroTipo, filtroStatus, filtroUtilizador } = filtros;

  useEffect(() => {
    writeDashboardFilters({
      empresaId: storageScope.empresaId,
      userId: storageScope.userId,
      filters: filtros
    });
  }, [storageScope.empresaId, storageScope.userId, filtros]);

  const carregarPagina = useCallback(async (pagina = page) => {
    setIsLoading(true);
    const result = await carregarLeadsDashboard({
      filters: filtros,
      page: pagina,
      pageSize: 20
    });
    setLeads(result.data || []);
    setTotal(result.count || 0);
    setIsLoading(false);
    return result;
  }, [filtros, page]);

  const refetchLeads = useCallback(async () => carregarPagina(page), [carregarPagina, page]);

  useEffect(() => {
    void carregarPagina(page);
  }, [carregarPagina, page]);

  useEffect(() => {
    async function carregarUtilizadores() {
      const empresaId = await resolveEmpresaId(user);
      if (!empresaId) {
        setOpcoesUtilizador([]);
        setAgentes([]);
        return;
      }

      const { data, error } = await applyEmpresaScope(
        supabase
          .from("usuarios")
          .select("id, nome, email, empresa_id, ativo")
          .eq("ativo", true),
        empresaId
      ).order("nome", { ascending: true });

      if (error) {
        setOpcoesUtilizador([]);
        setAgentes([]);
        return;
      }

      const agentesData = (data || []).map((usuario) => ({
        id: usuario.id,
        nome: usuario.nome || usuario.email || "Utilizador não encontrado",
        email: usuario.email || ""
      }));

      setAgentes(agentesData);
      setOpcoesUtilizador(
        agentesData.map((usuario) => ({
          value: String(usuario.id),
          label: usuario.nome || "Utilizador"
        }))
      );
    }

    void carregarUtilizadores();
  }, [user]);

  const dados = leads;
  const totalPages = Math.max(1, Math.ceil(total / 20));

  async function exportarCSV() {
    const result = await carregarLeadsDashboard({
      filters: filtros,
      page: 1,
      pageSize: 10000
    });
    const csv = construirCsvLeads(result.data || []);
    const blob = new Blob([csv], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = "leads.csv";
    a.click();
  }

  function getInteractiveCellProps(lead) {
    return {
      onClick: () => onAbrirLead?.(lead.id),
      onMouseEnter: (event) => {
        const row = event.currentTarget.closest("tr");
        if (row) row.style.background = theme.colors.surfaceSoft;
      },
      onMouseLeave: (event) => {
        const row = event.currentTarget.closest("tr");
        if (row) row.style.background = theme.colors.surface;
      }
    };
  }

  function nomeAgente(agenteId) {
    return resolverNomeAgente(agentes, agenteId, user);
  }

  return {
    filtroTipo,
    filtroStatus,
    filtroUtilizador,
    busca,
    leadSelecionado,
    dados,
    page,
    total,
    totalPages,
    isLoading,
    setPage,
    opcoesUtilizador,
    setFiltroTipo,
    setFiltroStatus,
    setFiltroUtilizador,
    setBusca,
    setLeadSelecionado,
    exportarCSV,
    refetchLeads,
    getInteractiveCellProps,
    nomeAgente,
    formatarData: formatarDataDashboard
  };
}
