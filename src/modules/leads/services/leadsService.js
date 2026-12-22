import { normalizarTelefone, validarTelefone } from "../../../telefone";
import { auditMutation } from "../../audit/services";
import {
  fetchDashboardLeads,
  fetchLeadById,
  fetchLeadByTelefone,
  fetchLeadByTelefoneExcludingId,
  fetchLeadsByTipo,
  fetchProviderLeadByCrmLeadId,
  fetchLeadAuditHistory,
  fetchAuditActorProfiles,
  updateLeadById
} from "../repositories/leadsRepository";
import { fetchLeadLembreteAtivo } from "../repositories/leadLembretesRepository";
import { resolverContratoIdentidade } from "../utils/identityContract";
import { canManageLead } from "./leadPermissionService";
import {
  alterarLeadLembrete,
  carregarHistoricoLeadLembretes,
  concluirLeadLembrete,
  criarLeadLembrete
} from "./leadLembretesService";
import {
  buildMissingEmpresaError,
  hasEmpresaId,
  resolveEmpresaId,
  warnMissingEmpresaId
} from "../../../utils/empresaScope.js";
import {
  mergeRadarLeadMetadataIntoObservation,
  removeRadarLeadMetadataFromObservation
} from "../../radar/contracts/radarLeadMetadata";
import { supabase } from "../../../supabase";
import { formatarNomeApresentacao } from "../../../utils/nomes";
import { obterNomeUtilizadorAtual } from "./agentService";
import { getLeadStatusLabel } from "../statusCatalog";

async function enviarNotificacaoLeadAtribuida({
  leadId,
  alertId,
  responsavelId
}) {
  if (!leadId || !alertId || !responsavelId) return;

  try {
    await supabase.functions?.invoke("send-lead-assignment-email", {
      body: {
        leadId,
        alertId,
        responsavelId
      }
    });
  } catch (notificationError) {
    console.warn("[LeadAssignment] Falha ao solicitar e-mail:", notificationError);
  }
}

export function calcularDataLembrete(opcao, dataPersonalizada, hoje = new Date()) {
  if (opcao === "personalizada") return dataPersonalizada || "";

  const dias = Number(opcao);
  if (!Number.isInteger(dias) || dias < 0) return "";

  const data = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + dias);
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

async function executarMutacaoComErro(mutationHandler) {
  const result = await mutationHandler();
  if (result?.error) throw result.error;
  return result;
}

function criarErroForbidden() {
  return new Error("Não possui permissões para alterar esta Lead.");
}

async function carregarLeadAutorizada(leadId, empresaId, user, autorizador) {
  const { data: lead, error } = await fetchLeadById(leadId, empresaId);
  if (error) throw error;

  if (!lead || !autorizador(user, lead)) {
    throw criarErroForbidden();
  }

  return lead;
}

function criarContextoAuditoriaLeads({
  user,
  leadId,
  action,
  details = {},
  eventType
}) {
  const contrato = resolverContratoIdentidade(user);

  return {
    userId: contrato.authUserId,
    empresaId: user?.empresa_id || user?.user_metadata?.empresa_id || null,
    modulo: "leads",
    entidade: "leads",
    entidadeId: leadId || null,
    metadata: {
      action,
      eventType,
      responsavelContrato: {
        responsavelId: contrato.responsavelId,
        usuarioId: contrato.usuarioId,
        authUserId: contrato.authUserId
      },
      ...details
    }
  };
}

export async function carregarLeadsPorTipo(tipo) {
  const empresaId = await resolveEmpresaId();
  if (!hasEmpresaId(empresaId)) {
    warnMissingEmpresaId();
    return { data: [], error: null };
  }

  const { data, error } = await fetchLeadsByTipo(tipo, empresaId);

  if (error) return { data: [], error };
  return { data: data || [], error: null };
}

export async function carregarLeadsDashboard({
  filters = {},
  page = 1,
  pageSize = 20
} = {}) {
  const empresaId = await resolveEmpresaId();
  if (!hasEmpresaId(empresaId)) {
    warnMissingEmpresaId();
    return { data: [], count: 0, error: null };
  }

  const { data, count, error } = await fetchDashboardLeads(empresaId, {
    filters,
    page,
    pageSize
  });

  if (error) return { data: [], count: 0, error };
  return { data: data || [], count: typeof count === "number" ? count : 0, error: null };
}

export async function alterarTipoLead(leadId, novoTipo, user) {
  try {
    const empresaId = await resolveEmpresaId(user);
    if (!hasEmpresaId(empresaId)) {
      warnMissingEmpresaId();
      return { error: buildMissingEmpresaError() };
    }

    const leadAtual = await carregarLeadAutorizada(leadId, empresaId, user, canManageLead);

    const contexto = criarContextoAuditoriaLeads({
      user,
      leadId,
      eventType: "update",
      action: "alterar_tipo_lead",
      details: {
        mutation: "type_change",
        before: {
          tipo: leadAtual?.tipo || null
        },
        after: {
          tipo: novoTipo
        }
      }
    });

    const result = await auditMutation("update", () => executarMutacaoComErro(() => updateLeadById(leadId, {
      tipo: novoTipo,
      updated_at: new Date().toISOString()
    }, empresaId)), contexto);

    return { error: null, data: result?.data || null };
  } catch (error) {
    return { error };
  }
}

export async function salvarObservacaoLead(leadId, observacoes, user) {
  try {
    const empresaId = await resolveEmpresaId(user);
    if (!hasEmpresaId(empresaId)) {
      warnMissingEmpresaId();
      return { error: buildMissingEmpresaError() };
    }

    const leadAtual = await carregarLeadAutorizada(leadId, empresaId, user, canManageLead);
    const observacoesCompletas = [leadAtual.observacoes, observacoes].filter(Boolean).join("\n\n");

    const contexto = criarContextoAuditoriaLeads({
      user,
      leadId,
      eventType: "update",
      action: "adicionar_observacao_lead",
      details: {
        mutation: "observation_added",
        observacao: observacoes
      }
    });

    const result = await auditMutation("update", () => executarMutacaoComErro(() => updateLeadById(leadId, {
      observacoes: observacoesCompletas,
      updated_at: new Date().toISOString()
    }, empresaId)), contexto);

    return { error: null, data: result?.data || null, observacoes: observacoesCompletas };
  } catch (error) {
    return { error };
  }
}

export async function carregarFichaLead(leadId, user = null) {
  const empresaId = await resolveEmpresaId(user);
  if (!hasEmpresaId(empresaId)) {
    warnMissingEmpresaId();
    return { lead: null, form: null, error: null };
  }

  const { data, error } = await fetchLeadById(leadId, empresaId);
  if (error) return { lead: null, form: null, error };

  const { data: lembreteAtivo, error: erroLembrete } = await fetchLeadLembreteAtivo(
    leadId,
    empresaId,
    resolverContratoIdentidade(user).usuarioId
  );
  if (erroLembrete) return { lead: null, form: null, error: erroLembrete };

  const telefoneNaoDisponivel = data.telefone_nao_disponivel === true;

  let providerLead = null;
  try {
    const { data: listing, error: providerLeadError } = await fetchProviderLeadByCrmLeadId(leadId, empresaId);
    if (providerLeadError) {
      console.warn("[FichaLead] Falha ao carregar provider_leads:", providerLeadError);
    } else {
      providerLead = listing?.provider_leads
        ? {
          ...listing.provider_leads,
          listing_is_active: listing.is_active,
          is_private_owner_override: listing.is_private_owner_override
        }
        : null;
    }
  } catch (providerLeadException) {
    console.warn("[FichaLead] Falha ao carregar provider_leads:", providerLeadException);
  }

  return {
    lead: data,
    providerLead,
    form: {
      nome: data.nome || "",
      telefone: telefoneNaoDisponivel ? "" : (data.telefone || ""),
      telefone_nao_disponivel: telefoneNaoDisponivel,
      tipo: data.tipo || "morno",
      origem: data.origem || "",
      observacoes: removeRadarLeadMetadataFromObservation(data.observacoes),
      imovel_interesse: data.imovel_interesse || "",
      referencia_imovel: data.referencia_imovel || "",
      tipo_cliente: data.tipo_cliente || "",
      status: data.status || "novo",
      agente_id: data.agente_id || "",
      data_visita: data.data_visita || "",
      hora_visita: data.hora_visita || "",
      local_visita: data.local_visita || "",
      status_visita: data.status_visita || "",
      lembrete_ativo: Boolean(lembreteAtivo),
      data_lembrete: lembreteAtivo?.data_lembrete || "",
      hora_lembrete: lembreteAtivo?.hora_lembrete || "",
      lembrete_opcao: lembreteAtivo ? "personalizada" : "0"
    },
    error: null
  };
}

export function validarEntradaTelefone(valor) {
  const telefoneNormalizado = normalizarTelefone(valor);

  if (!telefoneNormalizado) {
    return { telefone: telefoneNormalizado, erro: "" };
  }

  return {
    telefone: telefoneNormalizado,
    erro: validarTelefone(telefoneNormalizado)
      ? ""
      : "Informe o telefone com 12 dígitos (indicativo + 9 dígitos)."
  };
}

export async function verificarLeadExistente(telefone) {
  if (!telefone || !validarTelefone(telefone)) return { lead: null, error: null };

  const empresaId = await resolveEmpresaId();
  if (!hasEmpresaId(empresaId)) {
    warnMissingEmpresaId();
    return { lead: null, error: null };
  }

  const { data, error } = await fetchLeadByTelefone(telefone, empresaId);

  if (error) return { lead: null, error };

  return { lead: data || null, error: null };
}

export async function salvarLeadFluxo({
  nome,
  telefone,
  telefone_nao_disponivel = false,
  tipo,
  origem,
  observacao,
  imovel_interesse = "",
  referencia_imovel = "",
  tipo_cliente = "",
  status = "novo",
  data_visita = "",
  hora_visita = "",
  local_visita = "",
  status_visita = "",
  lembrete_ativo = false,
  data_lembrete = "",
  hora_lembrete = "",
  lembrete_opcao = "0",
  user,
  agente_id = undefined,
  auditDetails = {}
}) {
  const telefoneNormalizado = normalizarTelefone(telefone);
  const telefoneNaoDisponivel = telefone_nao_disponivel === true;
  const hasPhone = !telefoneNaoDisponivel && Boolean(telefoneNormalizado);
  const dataLembrete = lembrete_ativo ? calcularDataLembrete(lembrete_opcao, data_lembrete) : null;
  const tipoClienteNormalizado = ["comprador", "vendedor"].includes(tipo_cliente) ? tipo_cliente : null;

  if (tipo_cliente && !tipoClienteNormalizado) {
    return { error: { message: "Tipo de cliente inválido." } };
  }

  if (lembrete_ativo && (!dataLembrete || !hora_lembrete)) {
    return { error: { message: "Escolha a data e a hora do lembrete." } };
  }

  if (hasPhone && !validarTelefone(telefoneNormalizado)) {
    return {
      error: { message: "Informe o telefone com 12 dígitos (indicativo + 9 dígitos).\n", invalidPhone: true }
    };
  }

  if (hasPhone) {
    const leadExistenteResult = await verificarLeadExistente(telefoneNormalizado);
    if (leadExistenteResult.error) return { error: leadExistenteResult.error };

    if (leadExistenteResult.lead) {
      return { duplicateLead: leadExistenteResult.lead, error: null };
    }
  }

  const contrato = resolverContratoIdentidade(user);
  const empresaId = await resolveEmpresaId(user);
  if (!hasEmpresaId(empresaId)) {
    warnMissingEmpresaId();
    return { error: buildMissingEmpresaError() };
  }

  const payload = {
    nome,
    telefone: hasPhone ? telefoneNormalizado : null,
    telefone_nao_disponivel: telefoneNaoDisponivel,
    tipo,
    origem,
    observacoes: observacao,
    status,
    agente_id: agente_id === undefined ? contrato.responsavelId : agente_id,
    empresa_id: empresaId,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };

  let createdLeadId = null;
  try {
    const { data, error } = await supabase.rpc(
      "create_lead_with_initial_assignment",
      {
        p_nome: payload.nome,
        p_telefone: payload.telefone,
        p_telefone_nao_disponivel: payload.telefone_nao_disponivel,
        p_tipo: payload.tipo,
        p_origem: payload.origem,
        p_observacoes: payload.observacoes,
        p_status: payload.status,
        p_responsavel_id: payload.agente_id,
        p_audit_details: {
          mutation: "lead_create",
          payload: {
            tipo,
            origem,
            agente_id: payload.agente_id,
            imovel_interesse: imovel_interesse || null,
            referencia_imovel: referencia_imovel || null,
            tipo_cliente: tipoClienteNormalizado
          },
          ...auditDetails
        }
      }
    );

    if (error) {
      return { error };
    }

    if (data?.status === "duplicate") {
      const duplicateLead = await fetchLeadById(data.lead_id, empresaId);
      return {
        error: duplicateLead.error,
        duplicateLead: duplicateLead.data || null,
        id: null
      };
    }

    if (data?.status === "error") {
      const messages = {
        lead_required: "Informe o nome da lead.",
        unauthorized: "Perfil não autorizado.",
        permission_denied: "Não possui permissões para criar esta lead.",
        responsavel_invalido: "Responsável inválido, inativo ou de outra empresa."
      };
      return { error: new Error(messages[data.code] || "Não foi possível criar a Lead.") };
    }

    if (data?.status !== "registered") {
      return { error: new Error("Não foi possível confirmar a criação da Lead.") };
    }

    const leadId = data.lead_id || null;
    if (!leadId) {
      return { error: new Error("Não foi possível obter o ID da Lead criada.") };
    }
    createdLeadId = leadId;

    if (status === "agendamento" && (data_visita || hora_visita || local_visita || status_visita)) {
      const visitaPayload = {
        data_visita: data_visita || null,
        hora_visita: hora_visita || null,
        local_visita: local_visita || null,
        status_visita: status_visita || null,
        updated_at: new Date().toISOString()
      };
      const contextoVisita = criarContextoAuditoriaLeads({
        user,
        leadId,
        eventType: "update",
        action: "registar_dados_visita_lead",
        details: {
          mutation: "lead_visit_create",
          after: visitaPayload
        }
      });
      await auditMutation(
        "update",
        () => executarMutacaoComErro(() => updateLeadById(leadId, visitaPayload, empresaId)),
        contextoVisita
      );
    }

    if (lembrete_ativo) {
      const resultadoLembrete = await criarLeadLembrete({
        leadId,
        user,
        dataLembrete,
        horaLembrete: hora_lembrete
      });
      if (resultadoLembrete?.error) {
        return { error: resultadoLembrete.error, id: leadId };
      }
    }

    if (data.alert_id && data.responsavel_id) {
      await enviarNotificacaoLeadAtribuida({
        leadId,
        alertId: data.alert_id,
        responsavelId: data.responsavel_id
      });
    }

    return { error: null, duplicateLead: null, id: leadId };
  } catch (error) {
    return { error, id: createdLeadId };
  }
}

function formatarDescricaoHistoricoLead(item, nomeResponsavel) {
  const metadata = item?.metadata && typeof item.metadata === "object" ? item.metadata : {};
  const action = metadata.action || item.event_type || "";
  const details = metadata.details && typeof metadata.details === "object"
    ? metadata.details
    : metadata;
  const before = details.before && typeof details.before === "object" ? details.before : {};
  const after = details.after && typeof details.after === "object" ? details.after : {};

  if (action === "criar_lead") {
    const dados = metadata.auditDetails?.dados_cadastro || metadata.payload || {};
    const detalhes = [
      dados.nome && `Nome: ${dados.nome}`,
      dados.telefone && `Telefone: ${dados.telefone}`,
      dados.tipo && `Tipo: ${dados.tipo}`,
      dados.origem && `Origem: ${dados.origem}`,
      dados.status && `Estado: ${getLeadStatusLabel(dados.status)}`,
      dados.agente_id && `Responsável: ${nomeResponsavel(dados.agente_id)}`,
      dados.imovel_interesse && `Imóvel de interesse: ${dados.imovel_interesse}`,
      dados.referencia_imovel && `Referência do Imóvel: ${dados.referencia_imovel}`
    ].filter(Boolean);
    return ["Lead criada", ...detalhes].join(" · ");
  }
  if (action === "adicionar_observacao_lead") {
    const observacao = details.observacao || metadata.observacao || metadata.observacoes;
    return observacao
      ? `Observação: ${String(observacao).trim()}`
      : "Observação adicionada";
  }
  if (action === "registar_dados_visita_lead") {
    return `Dados da visita registados: ${[after.data_visita, after.hora_visita, after.local_visita, after.status_visita].filter(Boolean).join(" · ")}`;
  }
  if (action === "importar_lead_radar" || metadata.importProviderLeadId) return "Lead importada via Radar";
  if (action === "transferir_responsavel_lead") {
    return `Responsável alterado: ${nomeResponsavel(metadata.responsavelAnterior)} → ${nomeResponsavel(metadata.novoResponsavel)}`;
  }
  if (action === "alterar_tipo_lead") return `Tipo alterado: ${before.tipo || "-"} → ${after.tipo || "-"}`;

  if (["criar_lembrete", "alterar_lembrete", "concluir_lembrete", "concluir_lembrete_lead", "cancelar_lembrete"].includes(action)) {
    const nomeAcao = {
      criar_lembrete: "Lembrete criado",
      alterar_lembrete: "Lembrete alterado",
      concluir_lembrete: "Lembrete concluído",
      concluir_lembrete_lead: "Lembrete concluído",
      cancelar_lembrete: "Lembrete cancelado"
    }[action];
    const dados = action === "concluir_lembrete" || action === "concluir_lembrete_lead" || action === "cancelar_lembrete"
      ? { ...before, ...after }
      : after;
    const data = dados.data_lembrete?.split("-").reverse().join("/");
    const detalhes = [
      dados.descricao && `Descrição: ${dados.descricao}`,
      data && `Data prevista: ${data}${dados.hora_lembrete ? ` às ${String(dados.hora_lembrete).slice(0, 5)}` : ""}`,
      dados.tipo && `Tipo: ${dados.tipo}`,
      dados.criado_por && `Responsável: ${nomeResponsavel(dados.criado_por)}`,
      dados.estado && `Estado: ${dados.estado}`
    ].filter(Boolean);
    if (action === "alterar_lembrete" && (before.data_lembrete !== after.data_lembrete || before.hora_lembrete !== after.hora_lembrete)) {
      const dataAnterior = before.data_lembrete?.split("-").reverse().join("/");
      if (dataAnterior) detalhes.push(`Data anterior: ${dataAnterior}${before.hora_lembrete ? ` às ${String(before.hora_lembrete).slice(0, 5)}` : ""}`);
    }
    return [nomeAcao, ...detalhes].join(" · ");
  }

  if (action === "editar_lead") {
    if (details.mutation === "notes_update") {
      const observacoes = after.observacoes;
      return observacoes
        ? `Acompanhamento: ${String(observacoes).trim()}`
        : "Observações/Acompanhamento atualizado";
    }

    const alteracoes = [];
    if (before.status !== after.status) alteracoes.push(`Estado alterado: ${getLeadStatusLabel(before.status)} → ${getLeadStatusLabel(after.status)}`);
    if (before.nome !== after.nome) alteracoes.push(`Nome: ${before.nome || "-"} → ${after.nome || "-"}`);
    if (before.telefone !== after.telefone) alteracoes.push(`Telefone: ${before.telefone || "-"} → ${after.telefone || "-"}`);
    if (before.telefone_nao_disponivel !== after.telefone_nao_disponivel) alteracoes.push("Disponibilidade do telefone alterada");
    if (before.tipo !== after.tipo) alteracoes.push(`Tipo: ${before.tipo || "-"} → ${after.tipo || "-"}`);
    if (before.tipo_cliente !== after.tipo_cliente) {
      const labelTipoCliente = (value) => value === "comprador" ? "Cliente Comprador" : value === "vendedor" ? "Cliente Vendedor" : "Sem classificação";
      alteracoes.push(`Tipo de cliente: ${labelTipoCliente(before.tipo_cliente)} → ${labelTipoCliente(after.tipo_cliente)}`);
    }
    if (before.origem !== after.origem) alteracoes.push(`Origem: ${before.origem || "-"} → ${after.origem || "-"}`);
    if (before.observacoes !== after.observacoes) {
      alteracoes.push(after.observacoes
        ? `Acompanhamento: ${String(after.observacoes).trim()}`
        : "Acompanhamento removido");
    }
    for (const [campo, label] of [["data_visita", "Data da visita"], ["hora_visita", "Hora da visita"], ["local_visita", "Local da visita"], ["status_visita", "Estado da visita"]]) {
      if (before[campo] !== after[campo]) alteracoes.push(`${label}: ${before[campo] || "-"} → ${after[campo] || "-"}`);
    }
    if (alteracoes.length) return alteracoes.join(" · ");
  }

  if (action) return action.replaceAll("_", " ");
  return "Ação sobre a Lead";
}

export async function carregarHistoricoLead({ leadId, user }) {
  const empresaId = await resolveEmpresaId(user);
  if (!hasEmpresaId(empresaId)) {
    return { data: [], error: buildMissingEmpresaError() };
  }

  const [logsResult, usuariosResult] = await Promise.all([
    fetchLeadAuditHistory(leadId, empresaId),
    fetchAuditActorProfiles(empresaId)
  ]);

  if (logsResult.error) return { data: [], error: logsResult.error };
  if (usuariosResult.error) return { data: [], error: usuariosResult.error };

  const usuarios = usuariosResult.data || [];
  const contrato = resolverContratoIdentidade(user);
  const usuarioAtualNome = obterNomeUtilizadorAtual(user);
  const normalizedLeadId = String(leadId || "");
  const nomeResponsavel = (id) => {
    if (!id) return "Sem responsável";
    const usuario = usuarios.find((item) => String(item.id) === String(id) || String(item.auth_user_id) === String(id));
    return usuario ? formatarNomeApresentacao([usuario.nome, usuario.apelido].filter(Boolean).join(" ") || usuario.email || "") : "Utilizador não identificado";
  };

  const rows = (logsResult.data || [])
    .filter((item) => {
      const metadata = item.metadata && typeof item.metadata === "object" ? item.metadata : {};
      const leadMetadataId = metadata.leadId || metadata.payload?.leadId || null;
      return item.status !== "error" && metadata.action !== "lead.alert.created" &&
        (String(item.entidade_id || "") === normalizedLeadId || String(leadMetadataId || "") === normalizedLeadId);
    })
    .map((item) => {
      const actorId = String(item.user_id || "");
      const actor = usuarios.find((usuario) =>
        String(usuario.id) === actorId ||
        String(usuario.auth_user_id) === actorId
      );

      let responsavel = "Utilizador não identificado";
      if (actor) {
        const nomeCompleto = [actor.nome, actor.apelido].filter(Boolean).join(" ").trim();
        responsavel = formatarNomeApresentacao(nomeCompleto || actor.email || "");
      } else if (contrato.idsRelacionados.includes(actorId)) {
        responsavel = formatarNomeApresentacao(usuarioAtualNome);
      } else if (!actorId) {
        responsavel = "Sistema";
      }

      return {
        id: item.id,
        created_at: item.created_at,
        descricao: formatarDescricaoHistoricoLead(item, nomeResponsavel),
        responsavel
      };
    })
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  return { data: rows, error: null };
}

export function prepararAtualizacaoLead({ form, telefoneNormalizado, telefoneNaoDisponivel, observacoesExistentes }) {
  const tipoCliente = ["comprador", "vendedor"].includes(form.tipo_cliente) ? form.tipo_cliente : null;
  return {
    nome: form.nome,
    telefone: telefoneNormalizado,
    telefone_nao_disponivel: telefoneNaoDisponivel,
    tipo: form.tipo,
    origem: form.origem,
    observacoes: mergeRadarLeadMetadataIntoObservation(form.observacoes, observacoesExistentes),
    status: form.status,
    tipo_cliente: tipoCliente,
    data_visita: form.status === "agendamento" ? (form.data_visita || null) : null,
    hora_visita: form.status === "agendamento" ? (form.hora_visita || null) : null,
    local_visita: form.status === "agendamento" ? (form.local_visita || null) : null,
    status_visita: form.status === "agendamento" ? (form.status_visita || null) : null,
    updated_at: new Date().toISOString()
  };
}

export async function salvarFichaLead({ leadId, form, user, atualizarCadastro = true, preservarObservacoes = false }) {
  const telefoneNaoDisponivel = form?.telefone_nao_disponivel === true;
  const telefoneNormalizado = telefoneNaoDisponivel ? null : normalizarTelefone(form.telefone);
  const empresaId = await resolveEmpresaId(user);
  if (!hasEmpresaId(empresaId)) {
    warnMissingEmpresaId();
    return { error: buildMissingEmpresaError() };
  }

  let leadAtual;
  try {
    leadAtual = await carregarLeadAutorizada(leadId, empresaId, user, canManageLead);
  } catch (error) {
    return { error };
  }

  if (!telefoneNaoDisponivel) {
    if (!validarTelefone(telefoneNormalizado)) {
      return {
        error: { message: "Informe o telefone com 12 dígitos (indicativo + 9 dígitos).", invalidPhone: true }
      };
    }

    const { data: leadDuplicada, error: erroDuplicado } = await fetchLeadByTelefoneExcludingId(leadId, telefoneNormalizado, empresaId);

    if (erroDuplicado) {
      return { error: erroDuplicado };
    }

    if (leadDuplicada) {
      return {
        error: { message: "Já existe uma lead cadastrada com este telefone.", duplicatePhone: true }
      };
    }
  }

  const { data: lembreteAtivoAtual, error: erroLembreteAtual } = await fetchLeadLembreteAtivo(
    leadId,
    empresaId,
    resolverContratoIdentidade(user).usuarioId
  );
  if (erroLembreteAtual) {
    return { error: erroLembreteAtual };
  }

  const dataLembrete = form.lembrete_ativo
    ? calcularDataLembrete(form.lembrete_opcao, form.data_lembrete) || null
    : null;

  if (form.lembrete_ativo && (!dataLembrete || !form.hora_lembrete)) {
    return { error: { message: "Escolha a data e a hora do lembrete." } };
  }

  const updatePayload = prepararAtualizacaoLead({
    form,
    telefoneNormalizado,
    telefoneNaoDisponivel,
    observacoesExistentes: leadAtual?.observacoes
  });
  if (preservarObservacoes) delete updatePayload.observacoes;

  try {
    const contexto = criarContextoAuditoriaLeads({
      user,
      leadId,
      eventType: "update",
      action: "editar_lead",
      details: {
        mutation: "lead_edit",
        statusChanged: (leadAtual?.status || null) !== (form.status || null),
        before: {
          status: leadAtual?.status || null,
          tipo: leadAtual?.tipo || null,
          tipo_cliente: leadAtual?.tipo_cliente || null,
          nome: leadAtual?.nome || null,
          telefone: leadAtual?.telefone || null,
          telefone_nao_disponivel: Boolean(leadAtual?.telefone_nao_disponivel),
          origem: leadAtual?.origem || null,
          observacoes: leadAtual?.observacoes || null,
          agente_id: leadAtual?.agente_id || null,
          data_visita: leadAtual?.data_visita || null,
          hora_visita: leadAtual?.hora_visita || null,
          local_visita: leadAtual?.local_visita || null,
          status_visita: leadAtual?.status_visita || null
        },
        after: {
          status: form.status || null,
          tipo: form.tipo || null,
          tipo_cliente: ["comprador", "vendedor"].includes(form.tipo_cliente) ? form.tipo_cliente : null,
          nome: form.nome || null,
          telefone: telefoneNormalizado || null,
          telefone_nao_disponivel: telefoneNaoDisponivel,
          origem: form.origem || null,
          observacoes: preservarObservacoes ? (leadAtual?.observacoes || null) : (form.observacoes || null),
          agente_id: leadAtual?.agente_id || null,
          data_visita: updatePayload.data_visita,
          hora_visita: updatePayload.hora_visita,
          local_visita: updatePayload.local_visita,
          status_visita: updatePayload.status_visita
        }
      }
    });

    if (atualizarCadastro) {
      await auditMutation("update", () => executarMutacaoComErro(() => updateLeadById(leadId, updatePayload, empresaId)), contexto);
    }

    if (form.lembrete_ativo) {
      if (lembreteAtivoAtual && (lembreteAtivoAtual.data_lembrete !== dataLembrete || String(lembreteAtivoAtual.hora_lembrete || "").slice(0, 5) !== String(form.hora_lembrete || "").slice(0, 5))) {
        const resultadoLembrete = await alterarLeadLembrete({
          lembreteId: lembreteAtivoAtual.id,
          user,
          dataLembrete: dataLembrete,
          horaLembrete: form.hora_lembrete
        });
        if (resultadoLembrete?.error) throw resultadoLembrete.error;
      } else if (!lembreteAtivoAtual) {
        const resultadoLembrete = await criarLeadLembrete({
          leadId,
          user,
          dataLembrete: dataLembrete,
          horaLembrete: form.hora_lembrete
        });
        if (resultadoLembrete?.error) throw resultadoLembrete.error;
      }
    } else if (lembreteAtivoAtual) {
      const resultadoLembrete = await concluirLeadLembrete({
        lembreteId: lembreteAtivoAtual.id,
        user
      });
      if (resultadoLembrete?.error) throw resultadoLembrete.error;
    }
  } catch (error) {
    return { error };
  }

  return { error: null };
}

export async function carregarHistoricoLembretesLead({ leadId, user }) {
  return carregarHistoricoLeadLembretes({ leadId, user });
}

export async function concluirLembreteLead({ leadId, user }) {
  const empresaId = await resolveEmpresaId(user);
  if (!hasEmpresaId(empresaId)) {
    warnMissingEmpresaId();
    return { error: buildMissingEmpresaError() };
  }

  try {
    await carregarLeadAutorizada(leadId, empresaId, user, canManageLead);

    const { data: lembreteAtivo, error: erroLembrete } = await fetchLeadLembreteAtivo(
      leadId,
      empresaId,
      resolverContratoIdentidade(user).usuarioId
    );
    if (erroLembrete) {
      return { error: erroLembrete };
    }

    if (!lembreteAtivo) {
      return { error: null };
    }

    return concluirLeadLembrete({
      lembreteId: lembreteAtivo.id,
      user
    });
  } catch (error) {
    return { error };
  }
}

export async function transferirLead({ leadId, agenteId, user, origem = "FichaLead" }) {
  try {
    const empresaId = await resolveEmpresaId(user);
    if (!hasEmpresaId(empresaId)) {
      warnMissingEmpresaId();
      return { error: buildMissingEmpresaError() };
    }

    const novoResponsavelId = agenteId || null;
    const { data, error } = await supabase.rpc("transfer_lead_assignment", {
      p_lead_id: leadId,
      p_novo_agente_id: novoResponsavelId,
      p_origem: origem
    });

    if (error) {
      return { error };
    }

    if (data?.status === "error") {
      const messages = {
        unauthorized: "Perfil não autorizado.",
        lead_not_found: "Lead não encontrada.",
        permission_denied: "Não possui permissões para alterar esta Lead.",
        responsavel_required: "Selecione o novo responsável.",
        responsavel_invalido: "Responsável inválido, inativo ou de outra empresa."
      };
      return { error: new Error(messages[data.code] || "Não foi possível transferir a Lead.") };
    }

    if (data?.status === "unchanged") {
      const leadAtual = await fetchLeadById(leadId, empresaId);
      return { error: leadAtual.error, data: leadAtual.data || null };
    }

    const leadAtual = await fetchLeadById(leadId, empresaId);
    if (leadAtual.error) {
      return { error: leadAtual.error };
    }

    if (data?.status === "transferred" && data.alert_id) {
      await enviarNotificacaoLeadAtribuida({
        leadId,
        alertId: data.alert_id,
        responsavelId: data.novoResponsavel
      });
    }

    return { error: null, data: leadAtual.data || null };
  } catch (error) {
    return { error };
  }
}

export async function transferirLeadsEmLote({ leadIds = [], agenteId, user, transferFn = transferirLead }) {
  const ids = Array.from(new Set((leadIds || []).filter(Boolean).map(String)));

  if (!ids.length) {
    return {
      error: null,
      totalSelecionado: 0,
      totalTransferido: 0,
      totalFalhado: 0,
      transferidas: [],
      falhadas: [],
      data: { transferidas: [], falhadas: [] }
    };
  }

  const transferidas = [];
  const falhadas = [];

  for (const leadId of ids) {
    const resultado = await transferFn({
      leadId,
      agenteId,
      user,
      origem: "DashboardLeadsBulkTransfer"
    });

    if (resultado?.error) {
      falhadas.push({
        leadId,
        error: resultado.error
      });
      continue;
    }

    transferidas.push(resultado?.data || { id: leadId });
  }

  return {
    error: null,
    totalSelecionado: ids.length,
    totalTransferido: transferidas.length,
    totalFalhado: falhadas.length,
    transferidas,
    falhadas,
    data: {
      transferidas,
      falhadas
    }
  };
}
