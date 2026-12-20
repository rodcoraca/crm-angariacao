import { normalizarTelefone, validarTelefone } from "../../../telefone";
import { auditMutation } from "../../audit/services";
import {
  fetchDashboardLeads,
  fetchLeadById,
  fetchLeadByTelefone,
  fetchLeadByTelefoneExcludingId,
  fetchLeadsByTipo,
  fetchProviderLeadByCrmLeadId,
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

export async function carregarLeadsDashboard() {
  const empresaId = await resolveEmpresaId();
  if (!hasEmpresaId(empresaId)) {
    warnMissingEmpresaId();
    return { data: [], error: null };
  }

  const { data, error } = await fetchDashboardLeads(empresaId);

  if (error) return { data: [], error };
  return { data: data || [], error: null };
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

    await carregarLeadAutorizada(leadId, empresaId, user, canManageLead);

    const contexto = criarContextoAuditoriaLeads({
      user,
      leadId,
      eventType: "update",
      action: "editar_lead",
      details: {
        mutation: "notes_update"
      }
    });

    const result = await auditMutation("update", () => executarMutacaoComErro(() => updateLeadById(leadId, {
      observacoes,
      updated_at: new Date().toISOString()
    }, empresaId)), contexto);

    return { error: null, data: result?.data || null };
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
  tipo,
  origem,
  observacao,
  user,
  agente_id = undefined,
  auditDetails = {}
}) {
  const telefoneNormalizado = normalizarTelefone(telefone);
  const hasPhone = Boolean(telefoneNormalizado);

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
    telefone_nao_disponivel: false,
    tipo,
    origem,
    observacoes: observacao,
    status: "novo",
    agente_id: agente_id === undefined ? contrato.responsavelId : agente_id,
    empresa_id: empresaId,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };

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
            agente_id: payload.agente_id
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

    if (data.alert_id && data.responsavel_id) {
      await enviarNotificacaoLeadAtribuida({
        leadId,
        alertId: data.alert_id,
        responsavelId: data.responsavel_id
      });
    }

    return { error: null, duplicateLead: null, id: leadId };
  } catch (error) {
    return { error };
  }
}

export function prepararAtualizacaoLead({ form, telefoneNormalizado, telefoneNaoDisponivel, observacoesExistentes }) {
  return {
    nome: form.nome,
    telefone: telefoneNormalizado,
    telefone_nao_disponivel: telefoneNaoDisponivel,
    tipo: form.tipo,
    origem: form.origem,
    observacoes: mergeRadarLeadMetadataIntoObservation(form.observacoes, observacoesExistentes),
    status: form.status,
    data_visita: form.status === "agendamento" ? (form.data_visita || null) : null,
    hora_visita: form.status === "agendamento" ? (form.hora_visita || null) : null,
    local_visita: form.status === "agendamento" ? (form.local_visita || null) : null,
    status_visita: form.status === "agendamento" ? (form.status_visita || null) : null,
    updated_at: new Date().toISOString()
  };
}

export async function salvarFichaLead({ leadId, form, user }) {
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
          nome: form.nome || null,
          telefone: telefoneNormalizado || null,
          telefone_nao_disponivel: telefoneNaoDisponivel,
          origem: form.origem || null,
          observacoes: form.observacoes || null,
          agente_id: leadAtual?.agente_id || null,
          data_visita: updatePayload.data_visita,
          hora_visita: updatePayload.hora_visita,
          local_visita: updatePayload.local_visita,
          status_visita: updatePayload.status_visita
        }
      }
    });

    await auditMutation("update", () => executarMutacaoComErro(() => updateLeadById(leadId, updatePayload, empresaId)), contexto);

    if (form.lembrete_ativo) {
      if (lembreteAtivoAtual) {
        const resultadoLembrete = await alterarLeadLembrete({
          lembreteId: lembreteAtivoAtual.id,
          user,
          dataLembrete: dataLembrete,
          horaLembrete: form.hora_lembrete
        });
        if (resultadoLembrete?.error) throw resultadoLembrete.error;
      } else {
        const resultadoLembrete = await criarLeadLembrete({
          leadId,
          user,
          dataLembrete: dataLembrete,
          horaLembrete: form.hora_lembrete
        });
        if (resultadoLembrete?.error) throw resultadoLembrete.error;
      }
    } else if (lembreteAtivoAtual) {
      await concluirLeadLembrete({
        lembreteId: lembreteAtivoAtual.id,
        user
      });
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
