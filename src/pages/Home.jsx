import { useEffect, useMemo, useRef, useState } from "react";
import { useTheme } from "../theme/ThemeContext";
import { usePermissions } from "../modules/auth/hooks";
import { useTenantContext } from "../modules/tenant";
import Badge from "../components/ui/Badge";
import EmptyState from "../components/ui/EmptyState";
import Card from "../components/ui/Card";
import KpiCard from "../components/ui/KpiCard";
import Tooltip from "../components/ui/Tooltip";
import Modal from "../components/ui/Modal";
import { notify } from "../components/ui/feedbackBus";
import {
  useCockpitActions,
  useCockpitAgenda,
  useCockpitKPIs,
  useCockpitPipeline,
  useCockpitProductivity,
  useCockpitRisk
} from "../modules/cockpit/hooks";
import { searchCockpitGlobal } from "../modules/cockpit/services";
import { createCockpitViewModel } from "../modules/cockpit/viewmodels";
import { concluirLembreteLead } from "../modules/leads/services";
import {
  formatarResumoSaudeImovel
} from "../modules/cockpit/utils/formatters";
import "./Home.css";

function obterNumeroMetric(value) {
  if (value === null || value === undefined) return 0;

  const sanitized = String(value).replace(/[^\d,.-]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  const parsed = Number.parseFloat(sanitized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function obterPercentagem(value) {
  const match = String(value || "").match(/-?\d+(?:[.,]\d+)?(?=%)/);
  if (!match) return null;

  const parsed = Number.parseFloat(match[0].replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}

function obterIniciais(label) {
  const normalized = String(label || "Utilizador").trim();
  if (!normalized) return "U";

  return normalized
    .split(/\s+/)
    .slice(0, 2)
    .map((chunk) => chunk[0]?.toUpperCase() || "")
    .join("") || "U";
}

function obterNomeEmpresaDescritivo(...candidatos) {
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  return candidatos
    .map((candidate) => String(candidate || "").trim())
    .find((candidate) => candidate && !uuidPattern.test(candidate))
    || "Empresa não identificada";
}

function obterVariantPrioridade(prioridade) {
  const key = String(prioridade || "").toLowerCase();
  if (key === "alta") return "danger";
  if (key === "media") return "warning";
  if (key === "baixa") return "success";
  return "neutral";
}

function criarSparkline(value, index) {
  const base = Math.max(obterNumeroMetric(value), 1);

  return Array.from({ length: 5 }, (_, itemIndex) => {
    const factor = ((base + (index + 1) * 7 + itemIndex * 5) % 9) + 3;
    return Math.max(24, Math.min(88, factor * 9));
  });
}

function obterDataLocal() {
  const agora = new Date();
  return `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}-${String(agora.getDate()).padStart(2, "0")}`;
}

const lembretesDisparadosSessao = new Set();
const COCKPIT_POSTIT_KEY = "osflow-cockpit-postit";
const POSTIT_COLORS = ["blue", "lime", "pink", "yellow"];

function getCockpitPostitStorageKey(user) {
  const tenant = (
    user?.user_metadata?.empresa_id
    || user?.user_metadata?.empresa
    || user?.user_metadata?.company_name
    || user?.empresa_id
    || "default"
  )?.toString() || "default";
  const userKey = user?.id || user?.user_metadata?.sub || "anonymous";
  return `${COCKPIT_POSTIT_KEY}:${tenant}:${userKey}`;
}

function lembreteDevido(item, agora = new Date()) {
  if (item.tipoAgenda !== "lembrete" || !item.dataLembrete || !item.horaLembrete) return false;
  const [ano, mes, dia] = item.dataLembrete.split("-").map(Number);
  const [hora, minuto] = item.horaLembrete.split(":").map(Number);
  const dataHora = new Date(ano, mes - 1, dia, hora, minuto || 0, 0, 0);
  return item.dataLembrete === obterDataLocal() && dataHora <= agora;
}

function reproduzirSomLembrete() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();
    const tocar = () => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = 760;
      gain.gain.setValueAtTime(0.42, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.28);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.28);
      oscillator.addEventListener("ended", () => context.close().catch(() => {}), { once: true });
    };

    if (context.state === "suspended") {
      context.resume().then(tocar).catch(() => context.close().catch(() => {}));
      return;
    }

    tocar();
  } catch {
    // O áudio pode ser bloqueado pelo browser sem interação prévia.
  }
}

function formatarDataAgenda(data) {
  if (!data) return "Data não definida";
  return new Intl.DateTimeFormat("pt-PT", { weekday: "long", day: "2-digit", month: "long" }).format(new Date(`${data}T00:00:00`));
}

function AgendaItems({ items, onOpenLead, onCompleteReminder, completingReminderIds = new Set(), emptyTitle }) {
  if (!items.length) return <EmptyState title={emptyTitle} />;

  return (
    <div className="cockpit-agenda-list">
      {items.map((item) => {
        const content = (
          <>
            <div className="cockpit-agenda-item__time">{item.hora}</div>
            <div className="cockpit-agenda-item__type">
              {item.tipoAgenda === "lembrete"
                ? "🔔 Lembrete"
                : item.tipoAgenda === "alerta_atribuicao"
                  ? "🔔 Nova lead atribuída"
                  : "📅 Visita"}
            </div>
            <strong className="cockpit-agenda-item__title">{item.nome}</strong>
            <span className="cockpit-agenda-item__client">{item.informacaoCurta}</span>
          </>
        );

        if (item.tipoAgenda !== "lembrete") {
          return (
            <Tooltip key={item.id} content={item.tooltip} placement="top">
              <button
                type="button"
                className={`cockpit-agenda-item${item.tipoAgenda === "alerta_atribuicao" ? " cockpit-agenda-item--activity" : ""}`}
                onClick={() => onOpenLead?.(item.leadId)}
                disabled={!onOpenLead}
              >
                {content}
              </button>
            </Tooltip>
          );
        }

        const isCompleting = completingReminderIds.has(item.leadId);

        return (
          <Tooltip key={item.id} content={item.tooltip} placement="top">
            <div className="cockpit-agenda-item cockpit-agenda-item--lembrete">
              <button
                type="button"
                className="cockpit-agenda-item__time"
                style={{ padding: 0, border: 0, background: "transparent", color: "inherit", font: "inherit", textAlign: "left", cursor: "pointer" }}
                onClick={() => onOpenLead?.(item.leadId)}
              >
                {item.hora}
              </button>
              <button
                type="button"
                className="cockpit-agenda-item__type"
                style={{ padding: 0, border: 0, background: "transparent", color: "inherit", font: "inherit", textAlign: "left", cursor: "pointer" }}
                onClick={() => onOpenLead?.(item.leadId)}
              >
                {item.tipoAgenda === "lembrete" ? "🔔 Lembrete" : "📅 Visita"}
              </button>
              <button
                type="button"
                className="cockpit-agenda-item__title"
                style={{ padding: 0, border: 0, background: "transparent", color: "inherit", font: "inherit", textAlign: "left", cursor: "pointer" }}
                onClick={() => onOpenLead?.(item.leadId)}
              >
                {item.nome}
              </button>
              <button
                type="button"
                className="cockpit-agenda-item__client"
                style={{ padding: 0, border: 0, background: "transparent", color: "inherit", font: "inherit", textAlign: "left", cursor: "pointer" }}
                onClick={() => onOpenLead?.(item.leadId)}
              >
                {item.informacaoCurta}
              </button>
              <div className="cockpit-agenda-item__actions">
                <button
                  type="button"
                  className="cockpit-agenda-action"
                  onClick={() => onCompleteReminder?.(item)}
                  disabled={isCompleting}
                >
                  {isCompleting ? "A concluir" : "Concluir"}
                </button>
                <button
                  type="button"
                  className="cockpit-agenda-action"
                  onClick={() => onOpenLead?.(item.leadId)}
                  disabled={!onOpenLead}
                >
                  Alterar
                </button>
              </div>
            </div>
          </Tooltip>
        );
      })}
    </div>
  );
}

export default function Home({ user, onOpenSearchResult = null, onOpenLead = null, onNavigate = null }) {
  const theme = useTheme();
  const { can } = usePermissions();
  const { activeEmpresa } = useTenantContext();
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isSearchLoading, setIsSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [lembretesConcluidosIds, setLembretesConcluidosIds] = useState(() => new Set());
  const [lembretesAConcluirIds, setLembretesAConcluirIds] = useState(() => new Set());
  const searchRef = useRef(null);
  const searchRequestRef = useRef(0);

  const agora = new Date();
  const hora = agora.getHours();

  function obterNomeApelidoUtilizadorAutenticado() {
    const nome = (user?.user_metadata?.nome || "").trim();
    const apelido = (user?.user_metadata?.apelido || "").trim();

    if (nome || apelido) return `${nome} ${apelido}`.trim();

    const fullName = (user?.user_metadata?.full_name || user?.user_metadata?.name || "").trim();
    return fullName;
  }

  function obterSaudacaoPorPeriodo(h) {
    if (h >= 0 && h <= 11) return "Bom dia";
    if (h >= 12 && h <= 18) return "Boa tarde";
    return "Boa noite";
  }

  const nomeUtilizador = obterNomeApelidoUtilizadorAutenticado();
  const dataAtual = agora.toLocaleDateString("pt-PT", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric"
  });
  const saudacao = nomeUtilizador
    ? `${obterSaudacaoPorPeriodo(hora)}, ${nomeUtilizador}`
    : "Bem-vindo.";
  const empresaSelecionada = obterNomeEmpresaDescritivo(
    activeEmpresa?.nome,
    user?.user_metadata?.empresa_nome,
    user?.user_metadata?.company_name
  );
  const avatarIniciais = obterIniciais(nomeUtilizador || user?.email || "OSFlow");
  const canViewUsers = can("users.view");

  const {
    kpis,
    pipeline,
    produtividade: produtividadeBase
  } = useMemo(() => createCockpitViewModel(theme), [theme]);

  const { data: kpisTopo } = useCockpitKPIs(kpis);
  const idsCarteiraImobiliaria = [
    "kpi-empreendimentos",
    "kpi-fracoes-registadas",
    "kpi-imoveis-nao-publicitados"
  ];
  const kpisCarteiraImobiliaria = kpisTopo.filter((kpi) => idsCarteiraImobiliaria.includes(kpi.id));
  const kpisComerciais = kpisTopo.filter((kpi) => !idsCarteiraImobiliaria.includes(kpi.id));
  const { data: pipelineComercial } = useCockpitPipeline(pipeline);
  const {
    data: acoesImediatasItems,
    loading: acoesImediatasLoading,
    error: acoesImediatasError
  } = useCockpitActions();
  const {
    data: agendaItems,
    futureData: futureAgendaItems,
    refresh: refreshAgenda
  } = useCockpitAgenda(user);
  const postitStorageKey = useMemo(() => getCockpitPostitStorageKey(user), [user]);
  const [postits, setPostits] = useState([]);
  const [postitDraft, setPostitDraft] = useState("");
  const [postitColor, setPostitColor] = useState("blue");
  const [postitEditing, setPostitEditing] = useState(false);
  const [editingPostitId, setEditingPostitId] = useState(null);
  const permissaoNotificacaoRef = useRef(false);

  useEffect(() => {
    if (!postitStorageKey) return;
    try {
      const current = window.localStorage.getItem(postitStorageKey);
      if (!current) {
        setPostits([]);
        setPostitDraft("");
        return;
      }
      const parsed = JSON.parse(current);
      const storedPostits = Array.isArray(parsed)
        ? parsed
        : parsed?.content
          ? [{ id: `postit-${Date.now()}`, content: parsed.content, color: "blue", state: parsed.state || "ativo", created_at: parsed.created_at || new Date().toISOString() }]
          : [];
      setPostits(storedPostits.filter((item) => item?.state === "ativo" && item.content));
      setPostitDraft("");
    } catch {
      setPostits([]);
      setPostitDraft("");
    }
  }, [postitStorageKey]);

  function persistPostits(nextPostits) {
    if (!postitStorageKey) return;
    window.localStorage.setItem(postitStorageKey, JSON.stringify(nextPostits));
    setPostits(nextPostits.filter((item) => item.state === "ativo"));
  }

  function handleSavePostit() {
    const cleaned = postitDraft.trim();
    if (!cleaned) return;
    const now = new Date().toISOString();
    const nextPostits = editingPostitId
      ? postits.map((item) => item.id === editingPostitId ? { ...item, content: cleaned, color: postitColor, atualizado_at: now } : item)
      : [...postits, { id: `postit-${Date.now()}`, content: cleaned, color: postitColor, state: "ativo", criado_at: now, atualizado_at: now }];
    persistPostits(nextPostits);
    setPostitDraft("");
    setPostitColor("blue");
    setEditingPostitId(null);
    setPostitEditing(false);
  }

  function editPostit(item) {
    setPostitDraft(item.content);
    setPostitColor(item.color || "blue");
    setEditingPostitId(item.id);
    setPostitEditing(true);
  }

  function selectPostit(item) {
    if (!item || postits[postits.length - 1]?.id === item.id) return;
    const nextPostits = [...postits.filter((postit) => postit.id !== item.id), item];
    persistPostits(nextPostits);
  }

  function handleDismissPostit(item) {
    persistPostits(postits.map((postit) => postit.id === item.id ? { ...postit, state: "dispensado", dispensado_at: new Date().toISOString() } : postit));
  }

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      refreshAgenda();
    }, 60000);
    return () => window.clearInterval(intervalId);
  }, [refreshAgenda]);

  useEffect(() => {
    const handleAlertViewed = () => {
      refreshAgenda();
    };

    window.addEventListener("osflow:agenda-alert-viewed", handleAlertViewed);
    return () => window.removeEventListener("osflow:agenda-alert-viewed", handleAlertViewed);
  }, [refreshAgenda]);

  useEffect(() => {
    agendaItems.filter((item) => lembreteDevido(item)).forEach((item) => {
      const key = `${item.leadId}:${item.dataLembrete}:${item.horaLembrete}`;
      if (lembretesDisparadosSessao.has(key)) return;
      lembretesDisparadosSessao.add(key);

      notify({
        message: `🔔 Lembrete: ${item.nome}${item.informacaoCurta ? ` · ${item.informacaoCurta}` : ""}`,
        variant: "warning",
        duration: 7000,
        actionLabel: "Abrir Lead",
        onAction: () => onOpenLead?.(item.leadId)
      });
      reproduzirSomLembrete();

      try {
        if ("Notification" in window) {
          const mostrar = () => {
            if (window.Notification.permission === "granted") {
              new window.Notification("OSFlow — Lembrete", { body: `${item.nome}${item.informacaoCurta ? ` · ${item.informacaoCurta}` : ""}` });
            }
          };
          if (window.Notification.permission === "default" && !permissaoNotificacaoRef.current) {
            permissaoNotificacaoRef.current = true;
            window.Notification.requestPermission().then(mostrar).catch(() => {});
          } else {
            mostrar();
          }
        }
      } catch {
        // A notificação do browser é opcional; o Toast interno já foi emitido.
      }
    });
  }, [agendaItems, onOpenLead]);
  const {
    data: imoveisSaudeItems,
    loading: imoveisSaudeLoading,
    error: imoveisSaudeError
  } = useCockpitRisk();
  const { data: produtividade } = useCockpitProductivity(produtividadeBase);
  const agendaItemsVisiveis = useMemo(
    () => agendaItems.filter((item) =>
      item.tipoAgenda === "alerta_atribuicao"
      || item.tipoAgenda !== "lembrete"
      || !lembretesConcluidosIds.has(item.leadId)
    ),
    [agendaItems, lembretesConcluidosIds]
  );
  const temPendenciasAgenda = agendaItemsVisiveis.some((item) =>
    item.tipoAgenda === "lembrete" || item.tipoAgenda === "alerta_atribuicao"
  );
  const futureAgendaGroups = useMemo(() => {
    const groups = new Map();
    futureAgendaItems.forEach((item) => {
      if (!groups.has(item.dataLembrete)) groups.set(item.dataLembrete, []);
      groups.get(item.dataLembrete).push(item);
    });
    return Array.from(groups.entries()).sort(([left], [right]) => left.localeCompare(right));
  }, [futureAgendaItems]);
  const [agendaModalOpen, setAgendaModalOpen] = useState(false);

  const renderKpiCard = (kpi, isCarteira = false) => {
    const targetView = {
      "kpi-empreendimentos": "estoque_np_empreendimentos",
      "kpi-imoveis-nao-publicitados": "estoque_np"
    }[kpi.id];
    const variacaoCarteira = {
      "kpi-empreendimentos": "Empreendimentos registados",
      "kpi-fracoes-registadas": "Unidades nos empreendimentos",
      "kpi-imoveis-nao-publicitados": "Imóveis no cadastro"
    }[kpi.id];

    const navegarParaIndicador = () => {
      if (targetView) onNavigate?.(targetView);
    };

    return (
      <KpiCard
        key={kpi.id}
        titulo={kpi.titulo}
        valor={kpi.valor}
        variacao={isCarteira ? variacaoCarteira : kpi.variacao}
        icone={kpi.icone}
        cor={kpi.cor}
        className={`cockpit-kpi-card os-cockpit-card${isCarteira ? " cockpit-kpi-card--carteira" : ""}`}
        role={targetView ? "link" : undefined}
        tabIndex={targetView ? 0 : undefined}
        aria-label={targetView ? `Abrir ${kpi.titulo}` : undefined}
        onClick={targetView ? navegarParaIndicador : undefined}
        onKeyDown={targetView ? (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            navegarParaIndicador();
          }
        } : undefined}
        style={{
          minHeight: 0,
          padding: "16px",
          borderRadius: "12px",
          cursor: targetView ? "pointer" : undefined
        }}
      />
    );
  };

  async function concluirLembreteAgenda(item) {
    if (!item?.leadId || lembretesAConcluirIds.has(item.leadId)) return;

    setLembretesAConcluirIds((prev) => new Set(prev).add(item.leadId));
    const result = await concluirLembreteLead({ leadId: item.leadId, user });

    if (result?.error) {
      notify({
        message: result.error.message || "Não foi possível concluir o lembrete.",
        variant: "danger",
        duration: 5000
      });
      setLembretesAConcluirIds((prev) => {
        const next = new Set(prev);
        next.delete(item.leadId);
        return next;
      });
      return;
    }

    setLembretesConcluidosIds((prev) => new Set(prev).add(item.leadId));
    setLembretesAConcluirIds((prev) => {
      const next = new Set(prev);
      next.delete(item.leadId);
      return next;
    });
    refreshAgenda();
  }

  const pipelineTotal = pipelineComercial.reduce((acc, item) => acc + obterNumeroMetric(item.value), 0);
  const negociosGanhos = pipelineComercial.find((item) => item.id === "pipeline-fechado")?.value || "0";
  const negociosGanhosNumero = obterNumeroMetric(negociosGanhos);
  const taxaConversao = pipelineTotal > 0 ? Math.round((negociosGanhosNumero / pipelineTotal) * 100) : 0;
  const melhorEtapa = [...pipelineComercial]
    .sort((left, right) => obterNumeroMetric(right.value) - obterNumeroMetric(left.value))[0];
  const metasKpi = {
    leads: kpisTopo.find((item) => item.id === "kpi-leads-ativas")?.valor || "--",
    negocios: kpisTopo.find((item) => item.id === "kpi-negocios-fechados")?.valor || "--",
    visitas: String(agendaItemsVisiveis.length),
    conversao: produtividade.find((item) => item.id === "prod-conversao")?.value || `${taxaConversao}%`
  };
  const volumesMeta = [
    obterNumeroMetric(metasKpi.leads),
    obterNumeroMetric(metasKpi.negocios),
    agendaItems.length,
    obterPercentagem(metasKpi.conversao) || taxaConversao
  ];
  const maiorVolumeMeta = Math.max(...volumesMeta, 1);

  const radarItems = produtividade.slice(0, 4).map((item, index) => {
    const percentagem = obterPercentagem(item.value);
    const numero = obterNumeroMetric(item.value);
    const basePercentual = percentagem !== null ? percentagem : Math.round((numero / Math.max(...produtividade.map((metric) => obterNumeroMetric(metric.value)), 1)) * 100);

    return {
      ...item,
      variation: item.hint || (percentagem !== null ? `${percentagem}%` : `${numero}`),
      progress: Math.max(12, Math.min(100, basePercentual || 12)),
      sparkline: criarSparkline(item.value, index)
    };
  });

  const alertas = [
    ...acoesImediatasItems.slice(0, 3).map((item) => ({
      id: item.id,
      titulo: item.categoria,
      detalhe: item.titulo,
      badge: item.prioridade,
      variant: obterVariantPrioridade(item.prioridade)
    }))
  ];

  if (imoveisSaudeItems[0]) {
    alertas.push({
      id: imoveisSaudeItems[0].id,
      titulo: "Documentacao pendente",
      detalhe: `${imoveisSaudeItems[0].nome} com ${imoveisSaudeItems[0].percentualCompletude}% de completude`,
      badge: "Critico",
      variant: imoveisSaudeItems[0].percentualCompletude < 50 ? "danger" : "warning"
    });
  }

  const objetivos = [
    {
      id: "objetivo-leads",
      label: "Leads",
      value: metasKpi.leads,
      progress: Math.round((obterNumeroMetric(metasKpi.leads) / maiorVolumeMeta) * 100),
      note: "Volume atual"
    },
    {
      id: "objetivo-negocios",
      label: "Negocios",
      value: metasKpi.negocios,
      progress: Math.round((obterNumeroMetric(metasKpi.negocios) / maiorVolumeMeta) * 100),
      note: "Ganhos registados"
    },
    {
      id: "objetivo-visitas",
      label: "Visitas",
      value: metasKpi.visitas,
      progress: Math.round((agendaItems.length / maiorVolumeMeta) * 100),
      note: "Agenda do dia"
    },
    {
      id: "objetivo-conversao",
      label: "Conversao",
      value: metasKpi.conversao,
      progress: obterPercentagem(metasKpi.conversao) || taxaConversao,
      note: "Taxa observada"
    }
  ].map((item) => ({
    ...item,
    progress: Math.max(8, Math.min(100, item.progress || 0))
  }));

  const pipelineResumo = [
    {
      id: "resumo-pipeline-total",
      label: "Funil",
      value: `${pipelineTotal}`,
      hint: "oportunidades em aberto"
    },
    {
      id: "resumo-pipeline-conversao",
      label: "Taxa de conversao",
      value: `${taxaConversao}%`,
      hint: "ganhos sobre total visivel"
    },
    {
      id: "resumo-pipeline-valor",
      label: "Valor do pipeline",
      value: "N/D",
      hint: "sem valor monetario exposto"
    },
    {
      id: "resumo-pipeline-ticket",
      label: "Ticket medio",
      value: "N/D",
      hint: "indisponivel neste contrato"
    },
    {
      id: "resumo-pipeline-ganhos",
      label: "Negocios ganhos",
      value: `${negociosGanhosNumero}`,
      hint: melhorEtapa ? `maior volume em ${melhorEtapa.label}` : "sem dados"
    }
  ];

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
    }, 250);

    return () => window.clearTimeout(timeoutId);
  }, [searchTerm]);

  useEffect(() => {
    const normalized = String(debouncedSearchTerm || "").trim();
    if (normalized.length < 2) {
      setSearchResults([]);
      setSearchError("");
      setIsSearchLoading(false);
      setHighlightedIndex(0);
      return;
    }

    const requestId = searchRequestRef.current + 1;
    searchRequestRef.current = requestId;
    setIsSearchLoading(true);
    setSearchError("");
    setIsSearchOpen(true);

    let cancelled = false;

    async function runSearch() {
      const { data, error } = await searchCockpitGlobal({
        term: normalized,
        currentUser: user,
        canViewUsers,
        companyName: empresaSelecionada
      });

      if (cancelled || requestId !== searchRequestRef.current) {
        return;
      }

      if (error) {
        console.error("[Home.searchCockpitGlobal]", error);
        setSearchResults([]);
        setSearchError("Não foi possível pesquisar agora.");
        setIsSearchLoading(false);
        setHighlightedIndex(0);
        return;
      }

      setSearchResults(data || []);
      setSearchError("");
      setIsSearchLoading(false);
      setHighlightedIndex(0);
    }

    runSearch();

    return () => {
      cancelled = true;
    };
  }, [canViewUsers, debouncedSearchTerm, empresaSelecionada, user]);

  useEffect(() => {
    function handlePointerDown(event) {
      if (!searchRef.current?.contains(event.target)) {
        setIsSearchOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, []);

  function closeSearch() {
    setIsSearchOpen(false);
    setHighlightedIndex(0);
  }

  function openSearchResult(result) {
    if (!result) return;

    onOpenSearchResult?.(result);
    setSearchTerm("");
    setDebouncedSearchTerm("");
    setSearchResults([]);
    setSearchError("");
    closeSearch();
  }

  function handleSearchSubmit(event) {
    event.preventDefault();
    const selected = searchResults[highlightedIndex] || searchResults[0] || null;
    if (selected) {
      openSearchResult(selected);
    }
  }

  function handleSearchKeyDown(event) {
    if (!isSearchOpen && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      setIsSearchOpen(true);
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      closeSearch();
      return;
    }

    if (!searchResults.length) {
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlightedIndex((value) => (value + 1) % searchResults.length);
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlightedIndex((value) => (value - 1 + searchResults.length) % searchResults.length);
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      openSearchResult(searchResults[highlightedIndex] || searchResults[0]);
    }
  }

  return (
    <div
      className="cockpit-premium"
      style={{
        "--cockpit-background": theme.colors.background,
        "--cockpit-surface": theme.colors.surface,
        "--cockpit-surface-soft": theme.colors.surfaceSoft,
        "--cockpit-border": "#101820",
        "--cockpit-text": "#101820",
        "--cockpit-muted": "#101820",
        "--cockpit-primary": theme.colors.primary,
        "--cockpit-success": theme.colors.success,
        "--cockpit-warning": theme.colors.warning,
        "--cockpit-danger": theme.colors.danger,
        "--cockpit-shadow": theme.shadow.sm,
        "--cockpit-radius": "12px"
      }}
    >
      <header className="cockpit-topbar">
        <div className="cockpit-topbar__left">
          <button type="button" className="cockpit-icon-button" aria-label="Abrir menu">|||</button>

          <div className="cockpit-topbar__title-block">
            <h1 className="cockpit-page-title cockpit-page-title--compact">Cockpit</h1>
          </div>

          <div className="cockpit-company-chip os-toolbar-field">
            <span className="cockpit-company-chip__label">Empresa</span>
            <strong className="cockpit-company-chip__value">{empresaSelecionada}</strong>
          </div>
        </div>

        <form className="cockpit-search-shell" onSubmit={handleSearchSubmit} ref={searchRef}>
          <label className="cockpit-search" aria-label="Pesquisar no cockpit">
            <span className="cockpit-search__icon">P</span>
            <input
              type="search"
              placeholder="Pesquisar leads, imóveis, negócios ou utilizadores"
              value={searchTerm}
              onChange={(event) => {
                setSearchTerm(event.target.value);
                setIsSearchOpen(Boolean(event.target.value.trim()));
              }}
              onKeyDown={handleSearchKeyDown}
              onFocus={() => {
                if (searchTerm.trim()) {
                  setIsSearchOpen(true);
                }
              }}
              aria-controls="cockpit-global-search-results"
              aria-autocomplete="list"
            />
          </label>

          {isSearchOpen ? (
            <div className="cockpit-search-results" id="cockpit-global-search-results" role="listbox">
              {isSearchLoading ? <div className="cockpit-search-results__state">A pesquisar...</div> : null}
              {!isSearchLoading && searchError ? <div className="cockpit-search-results__state">{searchError}</div> : null}
              {!isSearchLoading && !searchError && !searchResults.length ? (
                <div className="cockpit-search-results__state">Sem resultados para a pesquisa atual.</div>
              ) : null}
              {!isSearchLoading && !searchError && searchResults.length ? (
                <div className="cockpit-search-results__list">
                  {searchResults.map((result, index) => (
                    <button
                      key={result.id}
                      type="button"
                      className={`cockpit-search-result${index === highlightedIndex ? " cockpit-search-result--active" : ""}`}
                      onMouseEnter={() => setHighlightedIndex(index)}
                      onClick={() => openSearchResult(result)}
                      role="option"
                      aria-selected={index === highlightedIndex}
                    >
                      <span className="cockpit-search-result__icon" aria-hidden="true">{result.icon}</span>
                      <span className="cockpit-search-result__content">
                        <span className="cockpit-search-result__type">{result.type}</span>
                        <strong className="cockpit-search-result__title">{result.title}</strong>
                        <span className="cockpit-search-result__company">{result.company}</span>
                        <span className="cockpit-search-result__secondary">{result.secondary}</span>
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </form>

        <div className="cockpit-topbar__right">
          <div className="cockpit-topbar__meta">
            <span className="cockpit-topbar__meta-label">Hoje</span>
            <strong className="cockpit-topbar__meta-value">{dataAtual}</strong>
            <span className="cockpit-topbar__greeting">{saudacao}</span>
          </div>

          <button type="button" className="cockpit-icon-button cockpit-icon-button--accent" aria-label="Lembretes de hoje">
            🔔 {agendaItemsVisiveis.filter((item) =>
              item.tipoAgenda === "lembrete" || item.tipoAgenda === "alerta_atribuicao"
            ).length}
          </button>

          <div className="cockpit-avatar" title={nomeUtilizador || user?.email || "Utilizador autenticado"}>
            <span>{avatarIniciais}</span>
          </div>
        </div>
      </header>

      <section className="cockpit-kpi-grid" aria-label="Indicadores principais">
        {kpisComerciais.map((kpi) => renderKpiCard(kpi))}
      </section>

      <section aria-labelledby="cockpit-carteira-imobiliaria" style={{ display: "grid", gap: 12, marginTop: 24 }}>
        <div>
          <h2 id="cockpit-carteira-imobiliaria" style={{ margin: 0, fontSize: "1.15rem", color: theme.colors.text }}>Carteira Imobiliária</h2>
        </div>
        <div className="cockpit-kpi-grid cockpit-kpi-grid--carteira" aria-label="Indicadores da carteira imobiliária">
          {kpisCarteiraImobiliaria.map((kpi) => renderKpiCard(kpi, true))}
        </div>
      </section>

      <section className="cockpit-grid-12">
        <Card className="cockpit-panel os-cockpit-card cockpit-panel--pipeline cockpit-pipeline-panel" style={{ gridColumn: "span 8", padding: "16px", borderRadius: "12px", height: "100%" }}>
          <div className="cockpit-panel__header">
            <div>
              <h2 className="cockpit-panel__title">Pipeline comercial</h2>
              <p className="cockpit-panel__subtitle">Funil, conversao e leitura comercial numa unica vista.</p>
            </div>
            <Badge variant="primary">{pipelineComercial.length} etapas</Badge>
          </div>

          <div className="cockpit-stat-grid cockpit-stat-grid--five">
            {pipelineResumo.map((item) => (
              <div key={item.id} className="cockpit-stat-tile">
                <span className="cockpit-stat-tile__label">{item.label}</span>
                <strong className="cockpit-stat-tile__value">{item.value}</strong>
                <small className="cockpit-stat-tile__hint">{item.hint}</small>
              </div>
            ))}
          </div>

          <div className="cockpit-funnel-list">
            {pipelineComercial.map((item) => {
              const stageValue = obterNumeroMetric(item.value);
              const width = pipelineTotal > 0 ? Math.max(10, Math.round((stageValue / pipelineTotal) * 100)) : 10;

              return (
                <div key={item.id} className="cockpit-funnel-row">
                  <span className="cockpit-funnel-row__label">{item.label}</span>

                  <div className="cockpit-progress-track cockpit-progress-track--pipeline" aria-hidden="true">
                    <span className="cockpit-progress-bar" style={{ width: `${width}%` }} />
                  </div>

                  <strong className="cockpit-funnel-row__value">{item.value}</strong>
                </div>
              );
            })}
          </div>
        </Card>

        <div className="cockpit-right-column">
        <section
          className={`cockpit-postit-panel os-cockpit-card cockpit-agenda-panel${temPendenciasAgenda ? " cockpit-agenda-panel--pending" : ""}`}
          aria-label="Agenda de hoje"
        >
          <div className="cockpit-panel__header">
            <div>
              <h2 className="cockpit-panel__title">Agenda de hoje</h2>
              <p className="cockpit-panel__subtitle">Lembretes do dia e novas leads atribuídas.</p>
            </div>
            <Badge variant="primary">{agendaItemsVisiveis.filter((item) =>
              item.tipoAgenda === "lembrete" || item.tipoAgenda === "alerta_atribuicao"
            ).length || 0}</Badge>
          </div>
          {agendaItemsVisiveis.some((item) =>
            item.tipoAgenda === "lembrete" || item.tipoAgenda === "alerta_atribuicao"
          ) ? (
            <AgendaItems
              items={agendaItemsVisiveis.filter((item) =>
                item.tipoAgenda === "lembrete" || item.tipoAgenda === "alerta_atribuicao"
              )}
              onOpenLead={onOpenLead}
              onCompleteReminder={concluirLembreteAgenda}
              completingReminderIds={lembretesAConcluirIds}
              emptyTitle="Sem lembretes para hoje."
            />
          ) : <EmptyState title="Sem lembretes para hoje." style={{ width: "100%", boxSizing: "border-box", textAlign: "left", padding: "16px" }} />}
        </section>

        {futureAgendaItems.length ? <div className="cockpit-future-agenda-line cockpit-future-agenda-section">
          <div className="cockpit-future-agenda-hint">
            <div><strong>Você tem lembretes futuros</strong><span>{futureAgendaItems.length} lembretes agendados</span></div>
            <button type="button" onClick={() => setAgendaModalOpen(true)}>Abrir agenda →</button>
          </div>
        </div> : null}

        <section className="cockpit-postit-panel os-cockpit-card cockpit-postit-section" aria-label="Post-it">
          <div className="cockpit-panel__header">
            <div>
              <h2 className="cockpit-panel__title">Post-it</h2>
            </div>
            <button type="button" className="cockpit-postit-add" onClick={() => { setPostitDraft(""); setPostitColor("blue"); setEditingPostitId(null); setPostitEditing(true); }} aria-label="Novo post-it">+</button>
          </div>

          {postitEditing ? (
            <div className="cockpit-postit">
              <textarea value={postitDraft} onChange={(event) => setPostitDraft(event.target.value)} rows={3} className="cockpit-postit__textarea" placeholder="Escreva a sua anotação..." />
              <div className="cockpit-postit__colors" aria-label="Cor do Post-it">
                {POSTIT_COLORS.map((color) => <button key={color} type="button" className={`cockpit-postit__swatch cockpit-postit__swatch--${color}${postitColor === color ? " cockpit-postit__swatch--selected" : ""}`} onClick={() => setPostitColor(color)} aria-label={`Cor ${color}`} />)}
              </div>
              <div className="cockpit-postit__actions">
                <button type="button" className="cockpit-postit__button cockpit-postit__button--secondary" onClick={() => setPostitEditing(false)}>Cancelar</button>
                <button type="button" className="cockpit-postit__button cockpit-postit__button--primary" onClick={handleSavePostit}>Guardar</button>
              </div>
            </div>
          ) : postits.length ? (
            <div className="cockpit-postit-stack">
              {postits.map((item, index) => <article key={item.id} className={`cockpit-postit cockpit-postit--${item.color || "blue"}`} onClick={() => selectPostit(item)} style={{ "--postit-index": index, zIndex: index + 1 }}>
                <div className="cockpit-postit__content">{item.content}</div>
                <div className="cockpit-postit__actions">
                  <button type="button" className="cockpit-postit__button cockpit-postit__button--secondary" onClick={(event) => { event.stopPropagation(); editPostit(item); }}>Editar</button>
                  <button type="button" className="cockpit-postit__button cockpit-postit__button--primary" onClick={(event) => { event.stopPropagation(); handleDismissPostit(item); }}>✓ Dispensar</button>
                </div>
              </article>)}
            </div>
          ) : (
            <div className="cockpit-postit-empty">
              <p>Nenhuma anotação</p>
              <button type="button" className="cockpit-postit-add cockpit-postit-add--empty" onClick={() => { setPostitDraft(""); setPostitColor("blue"); setEditingPostitId(null); setPostitEditing(true); }}>+ Novo Post-it</button>
            </div>
          )}
        </section>



        <Modal
          open={agendaModalOpen}
          onClose={() => setAgendaModalOpen(false)}
          title="Agenda"
          size="xl"
          style={{ maxWidth: "min(1180px, calc(100vw - 24px))", maxHeight: "calc(100vh - 24px)" }}
        >
          <div className="cockpit-future-agenda-modal">
            {futureAgendaGroups.map(([date, items]) => (
              <section key={date} className="cockpit-future-agenda-day">
                <h4>{formatarDataAgenda(date)}</h4>
                <AgendaItems
                  items={items}
                  onOpenLead={onOpenLead}
                  onCompleteReminder={concluirLembreteAgenda}
                  completingReminderIds={lembretesAConcluirIds}
                  emptyTitle="Sem lembretes."
                />
              </section>
            ))}
            {!futureAgendaGroups.length ? <EmptyState title="Sem lembretes futuros" /> : null}
          </div>
        </Modal>
        </div>

        <Card className="cockpit-panel os-cockpit-card cockpit-radar-panel" style={{ gridColumn: "span 8", padding: "16px", borderRadius: "12px", height: "100%" }}>
          <div className="cockpit-panel__header">
            <div>
              <h2 className="cockpit-panel__title">Radar comercial</h2>
              <p className="cockpit-panel__subtitle">Produtividade compacta com sinais de tendencia.</p>
            </div>
            <Badge variant="success">Hoje</Badge>
          </div>

          <div className="cockpit-radar-grid">
            {radarItems.map((item) => (
              <article key={item.id} className="cockpit-radar-card">
                <div className="cockpit-radar-card__header">
                  <span className="cockpit-radar-card__label">{item.label}</span>
                  <strong className="cockpit-radar-card__value">{item.value}</strong>
                </div>

                <div className="cockpit-sparkline" aria-hidden="true">
                  {item.sparkline.map((height, index) => (
                    <span key={`${item.id}-${index}`} style={{ height: `${height}%` }} />
                  ))}
                </div>

                <div className="cockpit-radar-card__footer">
                  <small>{item.variation}</small>
                  <span>{item.progress}%</span>
                </div>
              </article>
            ))}
          </div>
        </Card>

        <Card className="cockpit-panel os-cockpit-card" style={{ gridColumn: "span 6", padding: "16px", borderRadius: "12px", height: "100%" }}>
          <div className="cockpit-panel__header">
            <div>
              <h2 className="cockpit-panel__title">Alertas</h2>
              <p className="cockpit-panel__subtitle">Pendencias criticas e itens que exigem acao.</p>
            </div>
            <Badge variant="warning">{alertas.length}</Badge>
          </div>

          {acoesImediatasLoading && !alertas.length ? (
            <p className="cockpit-empty-state">A carregar alertas...</p>
          ) : acoesImediatasError && !alertas.length ? (
            <p className="cockpit-empty-state">Erro ao carregar alertas.</p>
          ) : !alertas.length ? (
            <p className="cockpit-empty-state">Sem alertas prioritarios.</p>
          ) : (
            <div className="cockpit-alert-list">
              {alertas.slice(0, 4).map((item) => (
                <article key={item.id} className={`cockpit-alert-item cockpit-alert-item--${item.variant}`}>
                  <div className="cockpit-alert-item__content">
                    <strong>{item.titulo}</strong>
                    <p>{item.detalhe}</p>
                  </div>
                  <Badge variant={item.variant}>{item.badge}</Badge>
                </article>
              ))}
            </div>
          )}

          {!imoveisSaudeLoading && !imoveisSaudeError && Boolean(imoveisSaudeItems.length) ? (
            <div className="cockpit-risk-summary">
              {imoveisSaudeItems.slice(0, 2).map((item) => (
                <div key={item.id} className="cockpit-risk-summary__item">
                  <div className="cockpit-risk-summary__header">
                    <strong>{item.nome}</strong>
                    <span>{item.percentualCompletude}%</span>
                  </div>
                  <div className="cockpit-progress-track" aria-hidden="true">
                    <span
                      className="cockpit-progress-bar"
                      style={{
                        width: `${item.percentualCompletude}%`,
                        background: item.percentualCompletude < 50
                          ? theme.colors.danger
                          : item.percentualCompletude < 80
                            ? theme.colors.warning
                            : theme.colors.success
                      }}
                    />
                  </div>
                  <small>{formatarResumoSaudeImovel(item)}</small>
                </div>
              ))}
            </div>
          ) : null}
        </Card>

        <Card className="cockpit-panel os-cockpit-card" style={{ gridColumn: "span 6", padding: "16px", borderRadius: "12px", height: "100%" }}>
          <div className="cockpit-panel__header">
            <div>
              <h2 className="cockpit-panel__title">Objetivos</h2>
              <p className="cockpit-panel__subtitle">Leitura relativa dos principais volumes visiveis.</p>
            </div>
            <Badge variant="primary">4 frentes</Badge>
          </div>

          <div className="cockpit-goals-list">
            {objetivos.map((item) => (
              <div key={item.id} className="cockpit-goal-item">
                <div className="cockpit-goal-item__header">
                  <span>{item.label}</span>
                  <strong>{item.value}</strong>
                </div>

                <div
                  className="cockpit-progress-track"
                  role="progressbar"
                  aria-label={item.label}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={item.progress}
                >
                  <span className="cockpit-progress-bar" style={{ width: `${item.progress}%` }} />
                </div>

                <small>{item.note}</small>
              </div>
            ))}
          </div>

          <p className="cockpit-footnote">Metas exibidas com base no volume atual visivel no Cockpit. Receita e ticket medio continuam indisponiveis neste contrato de dados.</p>
        </Card>
      </section>

      <div className="cockpit-signature-row">
        <span className="cockpit-signature-row__status">Centro de comando OSFlow</span>
      </div>
    </div>
  );
}
