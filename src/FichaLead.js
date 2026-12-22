import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTheme } from "./theme/ThemeContext";
import { formatarNomeApresentacao } from "./utils/nomes";
import Button from "./components/Button";
import RadarButton from "./components/ui/Button";
import Modal from "./components/ui/Modal";
import DataTable from "./components/ui/DataTable";
import { notifyError, notifySuccess } from "./components/ui/feedbackBus";
import { getRadarService } from "./modules/radar/services/radarService";
import Input from "./Input";
import { LEAD_STATUSES } from "./modules/leads/statusCatalog";
import Card from "./components/Card";
import { useFichaLead } from "./modules/leads/hooks";
import { calcularDataLembrete } from "./modules/leads/services";
import { carregarHistoricoLembretesLead, carregarHistoricoLead } from "./modules/leads/services/leadsService";
import { badgeTipoFicha, labelTipoLead } from "./modules/leads/viewmodels";
import { criarOpcoesDropdownOrigemLead } from "./modules/leads/utils";
import { resolveRadarLeadImportInfo } from "./modules/radar/contracts/radarLeadMetadata";
import { useDirtyForm, useNavigationGuard } from "./shared/navigation";
import "./FichaLead.css";

export default function FichaLead({ leadId, user, voltar, mode = "edit", onCreated }) {
  const theme = useTheme();
  const {
    lead,
    form,
    providerLead,
    agentes,
    loading,
    salvando,
    transferindo,
    telefoneErro,
    atualizar,
    handleTelefoneChange,
    handleTelefoneNaoDisponivelChange,
    nomeAgente,
    salvar,
    transferirAgente,
    canManageLead,
    canTransferLead
  } = useFichaLead({ leadId, user, mode, onCreated });
  const { isDirty, isDirtyNow, markDirty, markClean, reset } = useDirtyForm();
  const [isEditing, setIsEditing] = useState(true);
  const [historicoLembretes, setHistoricoLembretes] = useState([]);
  const [historicoLead, setHistoricoLead] = useState([]);
  const [observacaoDraft, setObservacaoDraft] = useState("");
  const submittingRef = useRef(false);
  const [radarAdjustmentOpen, setRadarAdjustmentOpen] = useState(false);
  const [radarMaintenanceAction, setRadarMaintenanceAction] = useState(null);
  const [radarMaintenanceReason, setRadarMaintenanceReason] = useState("");
  const [radarMaintenanceSaving, setRadarMaintenanceSaving] = useState(false);
  const [radarAdjustmentState, setRadarAdjustmentState] = useState(null);
  const isEditingRef = useRef(true);

  useEffect(() => {
    let active = true;

    async function carregarHistorico() {
      if (!leadId || !user) {
        setHistoricoLembretes([]);
        return;
      }

      const { data, error } = await carregarHistoricoLembretesLead({ leadId, user });
      if (!active) return;

      if (error) {
        setHistoricoLembretes([]);
        return;
      }

      setHistoricoLembretes(data || []);
    }

    carregarHistorico();
    return () => { active = false; };
  }, [leadId, user]);

  useEffect(() => {
    let active = true;

    async function carregarHistoricoAccoes() {
      if (mode !== "edit" || !leadId || !user) {
        setHistoricoLead([]);
        return;
      }

      const { data, error } = await carregarHistoricoLead({ leadId, user });
      if (!active) return;
      if (error) notifyError("Não foi possível carregar o histórico da Lead.");
      setHistoricoLead(error ? [] : (data || []));
    }

    carregarHistoricoAccoes();
    return () => { active = false; };
  }, [leadId, user, mode]);

  const finishEditing = useCallback(() => {
    isEditingRef.current = false;
    setIsEditing(false);
  }, []);

  const isEditingNow = useCallback(() => isEditingRef.current, []);

  function abrirAjusteRadar() {
    setRadarMaintenanceAction(null);
    setRadarMaintenanceReason("");
    setRadarAdjustmentOpen(true);
  }

  function fecharAjusteRadar() {
    if (radarMaintenanceSaving) return;
    setRadarAdjustmentOpen(false);
    setRadarMaintenanceAction(null);
    setRadarMaintenanceReason("");
  }

  async function confirmarAjusteRadar() {
    const opportunityId = providerLead?.id;
    const reason = radarMaintenanceReason.trim();

    if (!opportunityId || !radarMaintenanceAction) {
      notifyError("Não foi possível identificar o imóvel original no Radar.");
      return;
    }
    if (!reason) {
      notifyError("Indique o motivo da operação.");
      return;
    }

    setRadarMaintenanceSaving(true);
    try {
      const service = getRadarService();
      const result = radarMaintenanceAction === "professional"
        ? await service.updateProfessionalClassification(opportunityId, user, reason)
        : await service.deactivateOpportunity(opportunityId, user, reason);

      if (!result?.ok) {
        notifyError(result?.message || "Não foi possível concluir o ajuste.");
        return;
      }

      setRadarAdjustmentState((current) => ({
        isPrivateOwner: radarMaintenanceAction === "professional" ? false : current?.isPrivateOwner,
        isActive: radarMaintenanceAction === "inactive" ? false : current?.isActive
      }));
      notifySuccess(radarMaintenanceAction === "professional"
        ? "Anunciante alterado para profissional."
        : "Oportunidade inativada.");

      setRadarAdjustmentOpen(false);
      setRadarMaintenanceAction(null);
      setRadarMaintenanceReason("");
    } catch (error) {
      notifyError(error?.message || "Não foi possível concluir o ajuste.");
    } finally {
      setRadarMaintenanceSaving(false);
    }
  }

  async function guardarFicha({ voltarAposGuardar = true, formOverride = null } = {}) {
    if (submittingRef.current) return null;
    submittingRef.current = true;
    try {
      const result = await salvar({ observacao: mode === "edit" ? observacaoDraft : "", formOverride });
      if (result?.observacaoGuardada) {
        setObservacaoDraft("");
        const historico = await carregarHistoricoLead({ leadId, user });
        if (historico.error) notifyError("Não foi possível atualizar o histórico da Lead.");
        else setHistoricoLead(historico.data || []);
      }
      if (mode === "create" && result?.partialCreated) {
        markClean();
        finishEditing();
        onCreated?.(result.id);
        return result;
      }
      if (!result?.error) {
        markClean();
        finishEditing();
        if (mode === "edit") {
          setObservacaoDraft("");
          const { data, error } = await carregarHistoricoLead({ leadId, user });
          if (error) notifyError("Não foi possível atualizar o histórico da Lead.");
          else setHistoricoLead(data || []);
        }
        if (mode === "create") {
          if (result.duplicateLead) {
            onCreated?.(result.duplicateLead.id);
            return result;
          }
          onCreated?.(result.id);
        } else if (voltarAposGuardar) {
          voltar?.();
        }
      }
      return result;
    } finally {
      submittingRef.current = false;
    }
  }

  useNavigationGuard({
    isDirty,
    isDirtyNow,
    isEditing,
    isEditingNow,
    onSave: () => guardarFicha({ voltarAposGuardar: false }),
    onDiscard: () => {
      reset();
      finishEditing();
    },
    onCancelEditing: finishEditing,
    markClean
  });

  function atualizarCampo(campo, valor) {
    markDirty();
    atualizar(campo, valor);
  }

  function atualizarTelefone(valor) {
    markDirty();
    handleTelefoneChange(valor);
  }

  function alterarOpcaoLembrete(opcao) {
    atualizarCampo("lembrete_opcao", opcao);
    if (opcao !== "personalizada") {
      atualizarCampo("data_lembrete", calcularDataLembrete(opcao, ""));
    }
  }

  async function criarLembrete() {
    if (mode === "create") {
      const hoje = new Date();
      const dataHoje = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`;
      atualizarCampo("lembrete_ativo", true);
      atualizarCampo("lembrete_opcao", "personalizada");
      atualizarCampo("data_lembrete", form.data_lembrete || dataHoje);
      atualizarCampo("hora_lembrete", form.hora_lembrete || "09:00");
      return { error: null };
    }

    const hoje = new Date();
    const dataHoje = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`;
    const proximaData = form.data_lembrete || dataHoje;
    const proximaHora = form.hora_lembrete || "09:00";

    atualizarCampo("lembrete_ativo", true);
    atualizarCampo("lembrete_opcao", "personalizada");
    atualizarCampo("data_lembrete", proximaData);
    atualizarCampo("hora_lembrete", proximaHora);

    const result = await guardarFicha({
      voltarAposGuardar: false,
      formOverride: { ...form, lembrete_ativo: true, lembrete_opcao: "personalizada", data_lembrete: proximaData, hora_lembrete: proximaHora }
    });
    if (result?.error) {
      return result;
    }

    return result;
  }

  const styles = useMemo(() => ({
    container: {
      position: "relative",
      background: theme.colors.surface,
      padding: mode === "create" ? theme.spacing.md : theme.spacing.lg,
      borderRadius: mode === "create" ? theme.borderRadius.lg : theme.borderRadius.xl,
      boxShadow: mode === "create" ? "0 2px 8px rgba(16,34,45,0.08)" : theme.shadow.lg,
      minHeight: mode === "create" ? "520px" : "580px"
    },
    backButton: {
      position: "absolute",
      top: theme.spacing.md,
      left: theme.spacing.md,
      zIndex: 10,
      minWidth: "46px",
      borderRadius: "8px",
      boxShadow: "0 1px 2px rgba(15, 23, 42, 0.06)"
    },
    header: {
      display: "flex",
      justifyContent: "space-between",
      gap: theme.spacing.lg,
      alignItems: "flex-start",
      marginBottom: mode === "create" ? theme.spacing.md : theme.spacing.lg
    },
    headerTitle: {
      margin: 0,
      fontSize: "1.8rem",
      lineHeight: 1.05,
      color: theme.colors.text
    },
    headerSubtitle: {
      margin: 0,
      color: theme.colors.muted,
      fontSize: "0.95rem"
    },
    badge: {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "10px 16px",
      borderRadius: theme.borderRadius.lg,
      fontWeight: 600,
      fontSize: "0.95rem"
    },
    infoBox: {
      background: theme.colors.surfaceSoft,
      color: theme.colors.text,
      padding: `${theme.spacing.sm} ${theme.spacing.md}`,
      borderRadius: theme.borderRadius.md,
      marginBottom: theme.spacing.lg,
      fontSize: "0.95rem"
    },
    radarBox: {
      background: theme.colors.surfaceSoft,
      color: theme.colors.text,
      padding: `${theme.spacing.sm} ${theme.spacing.md}`,
      borderRadius: theme.borderRadius.md,
      marginBottom: theme.spacing.lg,
      display: "grid",
      gap: theme.spacing.xs
    },
    radarTitle: {
      margin: 0,
      fontSize: "0.95rem",
      fontWeight: 700,
      color: theme.colors.text
    },
    radarLine: {
      margin: 0,
      color: theme.colors.text,
      fontSize: "0.9rem"
    },
    radarLink: {
      width: "fit-content",
      marginTop: theme.spacing.xs
    },
    grid: {
      display: "grid",
      gap: theme.spacing.md,
      marginBottom: mode === "create" ? theme.spacing.md : theme.spacing.lg
    },
    label: {
      display: "flex",
      flexDirection: "column",
      gap: theme.spacing.xs,
      fontSize: "0.95rem",
      color: theme.colors.muted
    },
    select: {
      borderRadius: theme.borderRadius.md,
      border: `1px solid ${theme.colors.border}`,
      padding: theme.spacing.sm,
      boxSizing: "border-box",
      background: theme.colors.inputBackground,
      color: theme.colors.text,
      fontSize: theme.typography.fontSize,
      outline: "none"
    },
    textarea: {
      marginTop: theme.spacing.xs,
      resize: "vertical"
    },
    fullWidthField: {
      width: "100%",
      marginTop: mode === "create" ? theme.spacing.md : theme.spacing.lg,
      paddingTop: mode === "create" ? theme.spacing.sm : 0,
      borderTop: mode === "create" ? `1px solid ${theme.colors.border}` : "none"
    },
    footer: {
      display: "flex",
      flexWrap: "wrap",
      justifyContent: "flex-end",
      gap: theme.spacing.sm,
      marginTop: theme.spacing.lg
    },
    btnSecondary: {
      minWidth: "150px"
    },
    btnPrimary: {
      minWidth: "170px"
    },
    errorText: {
      color: theme.colors.danger,
      fontSize: "13px",
      marginTop: theme.spacing.xs
    },
    visitSection: {
      display: "grid",
      gap: theme.spacing.md,
      marginTop: theme.spacing.lg,
      paddingTop: theme.spacing.md,
      borderTop: `1px solid ${theme.colors.border}`
    },
    visitTitle: {
      margin: 0,
      color: theme.colors.text,
      fontSize: "1rem"
    },
    reminderSection: {
      display: "grid",
      gap: theme.spacing.md,
      marginTop: mode === "create" ? theme.spacing.sm : theme.spacing.lg,
      paddingTop: mode === "create" ? theme.spacing.sm : theme.spacing.md,
      borderTop: `1px solid ${theme.colors.border}`
    },
    reminderHistorySection: {
      display: "grid",
      gap: theme.spacing.md,
      marginTop: theme.spacing.lg,
      paddingTop: theme.spacing.md,
      borderTop: `1px solid ${theme.colors.border}`
    },
    reminderHistoryList: {
      display: "grid",
      gap: theme.spacing.sm
    },
    reminderHistoryItem: {
      display: "grid",
      gap: "6px",
      padding: theme.spacing.sm,
      border: `1px solid ${theme.colors.border}`,
      borderRadius: theme.borderRadius.md,
      background: theme.colors.surfaceSoft
    },
    reminderHistoryMeta: {
      display: "flex",
      gap: theme.spacing.sm,
      flexWrap: "wrap",
      color: theme.colors.muted,
      fontSize: "0.82rem"
    },
    loading: {
      minHeight: "280px",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      color: theme.colors.muted,
      fontSize: "1rem"
    }
  }), [theme, mode]);

  if (loading) return <Card style={styles.loading}>A carregar ficha...</Card>;
  if (!lead || !form) return <Card style={styles.loading}>Lead não encontrada.</Card>;

  const badgeType = badgeTipoFicha(theme, form.tipo);
  const podeGerir = canManageLead(lead);
  const podeTransferir = canTransferLead(lead);
  const radarImportInfo = resolveRadarLeadImportInfo(lead, form, providerLead);
  const radarPrivateOwner = radarAdjustmentState?.isPrivateOwner
    ?? (providerLead?.is_private_owner_override === false
      ? false
      : providerLead?.is_private_owner_override === true
        ? true
        : providerLead?.is_private_owner === true);
  const radarListingActive = radarAdjustmentState?.isActive ?? providerLead?.listing_is_active === true;
  const origemOptions = criarOpcoesDropdownOrigemLead({
    includeSemOrigem: true,
    includeOutro: false,
    currentValue: form.origem
  });

  return (
    <Card className={mode === "create" ? "ficha-cadastro" : "ficha-lead"} style={styles.container}>
      <div style={styles.header}>
        <div>
          <h2 style={styles.headerTitle}>{mode === "create" ? "Cadastrar Lead" : "Ficha da Lead"}</h2>
          <p style={styles.headerSubtitle}>{mode === "create" ? "Novo cadastro" : `Criada em ${formatarData(lead.created_at)}`}</p>
        </div>

        {mode !== "create" ? (
          <span style={{ ...styles.badge, ...badgeType }}>{labelTipoLead(form.tipo)}</span>
        ) : null}
      </div>

      {mode !== "create" ? (
        <div style={styles.infoBox}>
          <strong>Agente responsável:</strong> {nomeAgente(lead.agente_id)}
        </div>
      ) : null}

      {mode !== "create" && radarImportInfo ? (
        <div style={styles.radarBox}>
          <h3 style={styles.radarTitle}>Origem da Lead</h3>
          <p style={styles.radarLine}><strong>Provider:</strong> {radarImportInfo.provider || "-"}</p>
          <p style={styles.radarLine}><strong>ID externo:</strong> {radarImportInfo.externalId || "-"}</p>
          <p style={styles.radarLine}><strong>Importada em:</strong> {formatarData(radarImportInfo.importedAt)}</p>
          <p style={styles.radarLine}><strong>Estado:</strong> {radarImportInfo.status}</p>
          {radarImportInfo.url ? (
            <Button
              color="light"
              style={styles.radarLink}
              onClick={() => window.open(radarImportInfo.url, "_blank", "noopener,noreferrer")}
            >
              Ver anúncio original ↗
            </Button>
          ) : null}
          {providerLead?.id && radarListingActive ? (
            <Button
              variant="primary"
              size="lg"
              leftIcon="✎"
              style={{
                ...styles.radarLink,
                fontWeight: 700,
                padding: "12px 18px",
                border: `2px solid ${theme.colors.primary}`,
                boxShadow: "0 4px 12px rgba(15, 23, 42, 0.18)"
              }}
              onClick={abrirAjusteRadar}
            >
              Ajustar oportunidade no Radar
            </Button>
          ) : null}
          {providerLead?.id && !radarListingActive ? (
            <p style={styles.radarLine}>Esta oportunidade está inativa no Radar.</p>
          ) : null}
        </div>
      ) : null}

      {mode === "create" ? (
        <h3 id="dados-lead-title" className="ficha-cadastro-section-title">Dados da Lead</h3>
      ) : null}

      <div className={mode === "create" ? "ficha-cadastro-grid" : "ficha-lead-grid"} style={styles.grid}>
        <label style={styles.label}>
          Telefone
          <div className="ficha-cadastro-phone-input">
            <Input
              value={form.telefone || ""}
              onChange={(e) => atualizarTelefone(e.target.value)}
              maxLength={12}
              inputMode="numeric"
              disabled={!podeGerir || Boolean(form.telefone_nao_disponivel)}
              size="md"
              fullWidth
              style={{ flex: 1, width: "100%", marginTop: 0 }}
            />
          </div>
          <div className="ficha-cadastro-phone-option">
            <input
              type="checkbox"
              checked={Boolean(form.telefone_nao_disponivel)}
              onChange={(event) => {
                if (!podeGerir) return;
                markDirty();
                handleTelefoneNaoDisponivelChange(event.target.checked);
              }}
              disabled={!podeGerir}
            />
            <span>Não disponível</span>
          </div>
          {telefoneErro && <div style={styles.errorText}>{telefoneErro}</div>}
        </label>

        <label style={styles.label}>
          Nome
          <Input value={form.nome} onChange={(e) => atualizarCampo("nome", e.target.value)} disabled={!podeGerir} />
        </label>

        <label style={styles.label}>
          Tipo
          <select style={styles.select} value={form.tipo} onChange={(e) => atualizarCampo("tipo", e.target.value)} disabled={!podeGerir}>
            <option value="quente">Quente</option>
            <option value="morno">Morno</option>
            <option value="frio">Frio</option>
          </select>
        </label>

        <label style={styles.label}>
          Origem
          <select style={styles.select} value={form.origem} onChange={(e) => atualizarCampo("origem", e.target.value)} disabled={!podeGerir}>
            {origemOptions.map((option) => (
              <option key={option.value || "sem-origem"} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>

        <label style={styles.label}>
          Status
          <select style={styles.select} value={form.status} onChange={(e) => atualizarCampo("status", e.target.value)} disabled={!podeGerir}>
            {LEAD_STATUSES.map((status) => (
              <option key={status.value} value={status.value}>{status.label}</option>
            ))}
          </select>
        </label>

        {podeTransferir ? (
          <label style={styles.label}>
            Agente responsável
            <select
              style={styles.select}
              value={form.agente_id}
              onChange={async (e) => {
                const result = await transferirAgente(e.target.value);
                if (mode === "edit" && result && !result.error) {
                  const historico = await carregarHistoricoLead({ leadId, user });
                  if (historico.error) notifyError("Não foi possível atualizar o histórico da Lead.");
                  else setHistoricoLead(historico.data || []);
                }
              }}
              disabled={transferindo}
            >
              <option value="">Sem agente</option>
              {agentes.map((agente) => (
                <option key={agente.id} value={agente.id}>
                  {formatarNomeApresentacao(agente.nome)}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label style={styles.label}>
            Agente responsável
            <Input value={nomeAgente(lead.agente_id) || "Sem agente"} disabled />
          </label>
        )}
        {mode !== "create" ? (
          <label style={styles.label}>
            Tipo de cliente
            <select
              style={styles.select}
              value={form.tipo_cliente || ""}
              onChange={(e) => atualizarCampo("tipo_cliente", e.target.value)}
              disabled={!podeGerir}
            >
              <option value="">Sem classificação</option>
              <option value="comprador">Cliente Comprador</option>
              <option value="vendedor">Cliente Vendedor</option>
            </select>
          </label>
        ) : null}
        {mode === "create" ? (
          <>
            <label style={styles.label}>
              Imóvel de interesse
              <Input value={form.imovel_interesse} onChange={(e) => atualizarCampo("imovel_interesse", e.target.value)} disabled={!podeGerir} />
            </label>
            <label style={styles.label}>
              Referência do Imóvel
              <Input value={form.referencia_imovel} onChange={(e) => atualizarCampo("referencia_imovel", e.target.value)} disabled={!podeGerir} />
            </label>
            <label style={styles.label}>
              Tipo de cliente
              <select
                style={styles.select}
                value={form.tipo_cliente}
                onChange={(e) => atualizarCampo("tipo_cliente", e.target.value)}
                disabled={!podeGerir}
                required
              >
                <option value="">Selecione</option>
                <option value="comprador">Cliente Comprador</option>
                <option value="vendedor">Cliente Vendedor</option>
              </select>
            </label>
          </>
        ) : null}
      </div>

      {form.status === "agendamento" ? (
        <section style={styles.visitSection} aria-labelledby="dados-visita-title">
          <h3 id="dados-visita-title" style={styles.visitTitle}>Dados da visita</h3>
          <div style={styles.grid}>
            <label style={styles.label}>
              Data
              <Input type="date" value={form.data_visita} onChange={(e) => atualizarCampo("data_visita", e.target.value)} disabled={!podeGerir} />
            </label>

            <label style={styles.label}>
              Hora
              <Input type="time" value={form.hora_visita} onChange={(e) => atualizarCampo("hora_visita", e.target.value)} disabled={!podeGerir} />
            </label>

            <label style={styles.label}>
              Local
              <Input value={form.local_visita} onChange={(e) => atualizarCampo("local_visita", e.target.value)} disabled={!podeGerir} />
            </label>

            <label style={styles.label}>
              Estado da visita
              <select style={styles.select} value={form.status_visita} onChange={(e) => atualizarCampo("status_visita", e.target.value)} disabled={!podeGerir}>
                <option value="">Por confirmar</option>
                <option value="confirmada">Confirmada</option>
                <option value="realizada">Realizada</option>
                <option value="cancelada">Cancelada</option>
              </select>
            </label>
          </div>
        </section>
      ) : null}

      <section className={mode === "create" ? "ficha-cadastro-reminder" : undefined} style={styles.reminderSection} aria-labelledby="lembrete-title">
        <h3 id="lembrete-title" style={styles.visitTitle}>Lembrete</h3>

        {!form.lembrete_ativo ? (
          <Button
            type="button"
            color="light"
            onClick={criarLembrete}
            disabled={!podeGerir}
            style={{ width: "fit-content" }}
          >
            + Criar Lembrete
          </Button>
        ) : (
          <div style={styles.grid}>
            <label style={styles.label}>
              Lembrar em:
              <select style={styles.select} value={form.lembrete_opcao} onChange={(e) => alterarOpcaoLembrete(e.target.value)} disabled={!podeGerir}>
                <option value="0">Hoje</option>
                <option value="1">Amanhã</option>
                <option value="3">3 dias</option>
                <option value="7">7 dias</option>
                <option value="14">14 dias</option>
                <option value="personalizada">Data personalizada</option>
              </select>
            </label>

            {form.lembrete_opcao === "personalizada" ? (
              <label style={styles.label}>
                Data do lembrete
                <Input type="date" value={form.data_lembrete} onChange={(e) => atualizarCampo("data_lembrete", e.target.value)} disabled={!podeGerir} />
              </label>
            ) : null}

            <label style={styles.label}>
              Hora do lembrete
              <Input type="time" value={form.hora_lembrete} onChange={(e) => atualizarCampo("hora_lembrete", e.target.value)} disabled={!podeGerir} />
            </label>
          </div>
        )}
      </section>

      {mode !== "create" ? (
        <section style={styles.reminderHistorySection} aria-labelledby="historico-lembretes-title">
          <h3 id="historico-lembretes-title" style={styles.visitTitle}>Histórico de Lembretes</h3>

          {historicoLembretes.length === 0 ? (
            <div style={{ color: theme.colors.muted }}>Sem lembretes concluídos.</div>
          ) : (
            <div style={styles.reminderHistoryList}>
              {historicoLembretes.map((lembrete) => (
                <div key={lembrete.id} style={styles.reminderHistoryItem}>
                  <strong>
                    {formatarDataLeitura(lembrete.data_lembrete)} {lembrete.hora_lembrete ? `• ${formatarHoraLeitura(lembrete.hora_lembrete)}` : ""}
                  </strong>
                  <div style={styles.reminderHistoryMeta}>
                    <span>Estado: {lembrete.estado}</span>
                    <span>Criação: {formatarDataHoraLeitura(lembrete.criado_at)}</span>
                    <span>Conclusão: {formatarDataHoraLeitura(lembrete.concluido_at)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {mode !== "create" ? (
        <label style={{ ...styles.label, ...styles.fullWidthField }}>
          Observações
          <Input
            as="textarea"
            rows={6}
            style={styles.textarea}
            value={observacaoDraft}
            placeholder="Escreva uma nova observação..."
            onChange={(e) => {
              setObservacaoDraft(e.target.value);
              markDirty();
            }}
            disabled={!podeGerir}
          />
        </label>
      ) : (
        <label className="ficha-cadastro-observations" style={{ ...styles.label, ...styles.fullWidthField }}>
          Observações
          <Input
            as="textarea"
            rows={6}
            style={styles.textarea}
            value={form.observacoes}
            placeholder="Escreva uma observação inicial..."
            onChange={(e) => atualizarCampo("observacoes", e.target.value)}
            disabled={!podeGerir}
          />
        </label>
      )}

      {mode !== "create" ? (
        <section style={styles.reminderHistorySection} aria-labelledby="historico-lead-title">
          <h3 id="historico-lead-title" style={styles.visitTitle}>Histórico da Lead</h3>
          {historicoLead.length === 0 ? (
            <div style={{ color: theme.colors.muted }}>Sem ações registadas.</div>
          ) : (
            <DataTable
              compact
              sortable={false}
              rowKey="id"
              columns={[
                {
                  key: "created_at",
                  title: "Data e hora",
                  width: "18%",
                  render: (item) => formatarDataHoraLeitura(item.created_at)
                },
                {
                  key: "descricao",
                  title: "Descrição da ação",
                  width: "56%",
                  render: (item) => <span style={{ whiteSpace: "pre-wrap" }}>{item.descricao}</span>
                },
                {
                  key: "responsavel",
                  title: "Responsável",
                  width: "26%",
                  render: (item) => item.responsavel
                }
              ]}
              rows={historicoLead}
              rowProps={(_item, index) => ({
                style: {
                  background: index % 2 === 1 ? theme.colors.statusWarningSurface : theme.colors.surface
                }
              })}
            />
          )}
        </section>
      ) : null}

      <div style={styles.footer}>
        <Button color="light" style={styles.btnSecondary} onClick={voltar}>Cancelar</Button>
        <Button color="success" style={styles.btnPrimary} onClick={() => guardarFicha()} disabled={salvando || !podeGerir}>
          {salvando ? "A guardar..." : (mode === "create" ? "Cadastrar Lead" : "Guardar alterações")}
        </Button>
      </div>

      <Modal
        open={radarAdjustmentOpen}
        title={radarMaintenanceAction === "professional" ? "Alterar para profissional" : radarMaintenanceAction === "inactive" ? "Inativar oportunidade" : "Ajustar oportunidade"}
        onClose={fecharAjusteRadar}
      >
        {!radarMaintenanceAction ? (
          <div style={{ display: "grid", gap: theme.spacing.sm }}>
            {radarPrivateOwner ? (
              <RadarButton variant="ghost" onClick={() => setRadarMaintenanceAction("professional")}>
                Alterar para profissional
              </RadarButton>
            ) : null}
            <RadarButton variant="danger" onClick={() => setRadarMaintenanceAction("inactive")}>
              Inativar oportunidade
            </RadarButton>
          </div>
        ) : (
          <div style={{ display: "grid", gap: theme.spacing.sm }}>
            <p style={{ margin: 0, fontWeight: 600 }}>
              {radarMaintenanceAction === "professional" ? "Particular → Profissional" : "A oportunidade ficará inativa e deixará de ser considerada disponível. O registo não será apagado."}
            </p>
            <label style={{ display: "grid", gap: theme.spacing.xs }}>
              Motivo obrigatório
              <textarea
                value={radarMaintenanceReason}
                onChange={(event) => setRadarMaintenanceReason(event.target.value)}
                rows={4}
                required
                style={{
                  width: "100%",
                  resize: "vertical",
                  borderRadius: theme.borderRadius.md,
                  border: `1px solid ${theme.colors.border}`,
                  padding: theme.spacing.sm,
                  background: theme.colors.inputBackground,
                  color: theme.colors.text,
                  font: "inherit"
                }}
              />
            </label>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: theme.spacing.sm }}>
              <RadarButton variant="ghost" onClick={() => setRadarMaintenanceAction(null)} disabled={radarMaintenanceSaving}>
                Cancelar
              </RadarButton>
              <RadarButton
                variant={radarMaintenanceAction === "inactive" ? "danger" : "primary"}
                onClick={confirmarAjusteRadar}
                loading={radarMaintenanceSaving}
              >
                {radarMaintenanceAction === "inactive" ? "Inativar oportunidade" : "Guardar alteração"}
              </RadarButton>
            </div>
          </div>
        )}
      </Modal>
    </Card>
  );
}

function formatarData(data) {
  if (!data) return "-";
  return new Date(data).toLocaleString("pt-PT");
}

function formatarDataLeitura(data) {
  if (!data) return "-";
  return new Date(`${data}T00:00:00`).toLocaleDateString("pt-PT");
}

function formatarHoraLeitura(hora) {
  if (!hora) return "-";
  return hora.slice(0, 5);
}

function formatarDataHoraLeitura(dataHora) {
  if (!dataHora) return "-";
  return new Date(dataHora).toLocaleString("pt-PT");
}

