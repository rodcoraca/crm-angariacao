import { supabase } from "../../../supabase";
import { applyEmpresaScope } from "../../../utils/empresaScope";

export function queryCountLeadsAtivas() {
  return supabase
    .from("leads")
    .select("id", { count: "exact", head: true })
    .or("status.not.in.(convertido,nao_evoluiu,migrado),status.is.null");
}

export function queryCountLeadsByStatus(status) {
  return supabase
    .from("leads")
    .select("id", { count: "exact", head: true })
    .eq("status", status);
}

export function queryCountImoveisIncompletos() {
  return supabase
    .from("estoque_nao_publicitado")
    .select("id", { count: "exact", head: true })
    .or([
      "cmi.is.false",
      "cmi.is.null",
      "caderneta_predial.is.false",
      "caderneta_predial.is.null",
      "plantas.is.false",
      "plantas.is.null",
      "certificado_energetico.is.false",
      "certificado_energetico.is.null",
      "cartao_cidadao.is.false",
      "cartao_cidadao.is.null"
    ].join(","));
}

export function queryCountEmpreendimentos(empresaId = null) {
  return applyEmpresaScope(
    supabase.from("empreendimentos").select("id", { count: "exact", head: true }),
    empresaId
  );
}

export function queryCountUnidades(empresaId = null) {
  return applyEmpresaScope(
    supabase.from("unidades").select("id", { count: "exact", head: true }),
    empresaId
  );
}

export function queryCountImoveisNaoPublicitados(empresaId = null) {
  return applyEmpresaScope(
    supabase.from("estoque_nao_publicitado").select("id", { count: "exact", head: true }),
    empresaId
  );
}

export function queryCountAtividadesHoje(inicioIso, fimIso) {
  return supabase
    .from("logs_navegacao")
    .select("id", { count: "exact", head: true })
    .gte("created_at", inicioIso)
    .lt("created_at", fimIso);
}

export function queryLeadsSemContacto(camposBase, limite) {
  return supabase
    .from("leads")
    .select(camposBase)
    .eq("status", "novo")
    .order("created_at", { ascending: true })
    .limit(limite);
}

export function queryFollowupPendente(camposFollowup, dataLimiteIso, limite) {
  return supabase
    .from("leads")
    .select(camposFollowup)
    .eq("status", "em_contacto")
    .lt("updated_at", dataLimiteIso)
    .order("updated_at", { ascending: true })
    .limit(limite);
}

export function queryLeadsSemResponsavel(camposBase, limite) {
  return supabase
    .from("leads")
    .select(camposBase)
    .is("agente_id", null)
    .order("created_at", { ascending: true })
    .limit(limite);
}

export function queryLeadsConfirmacaoVisitasComData(camposComDataVisita) {
  return supabase
    .from("leads")
    .select(camposComDataVisita)
    .eq("status", "agendamento")
    .order("data_visita", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: true })
    .limit(50);
}

export function queryLeadsConfirmacaoVisitasSemData(camposSemDataVisita) {
  return supabase
    .from("leads")
    .select(camposSemDataVisita)
    .eq("status", "agendamento")
    .order("created_at", { ascending: true })
    .limit(50);
}

export function queryAgendaVisitasHoje(camposAgenda, inicioHojeIso, inicioAmanhaIso, limite, empresaId = null) {
  return applyEmpresaScope(supabase
    .from("leads")
    .select(camposAgenda)
    .eq("status", "agendamento")
    .gte("data_visita", inicioHojeIso)
    .lt("data_visita", inicioAmanhaIso)
    .order("data_visita", { ascending: true })
    .order("hora_visita", { ascending: true, nullsFirst: false })
    .limit(limite), empresaId);
}

export function queryAgendaLembretesHoje(camposLembrete, dataHoje, limite, empresaId = null, usuarioId = null) {
  let query = applyEmpresaScope(supabase
    .from("lead_lembretes")
    .select(`${camposLembrete},lead:lead_id (id,nome,telefone)`)
    .eq("estado", "ativo")
    .eq("tipo", "lembrete")
    .eq("data_lembrete", dataHoje)
    .order("hora_lembrete", { ascending: true, nullsFirst: false })
    .limit(limite), empresaId);

  if (usuarioId) query = query.eq("criado_por", usuarioId);
  return query;
}

export function queryAgendaLembretesFuturos(camposLembrete, dataInicio, dataFim = null, limite = null, empresaId = null, usuarioId = null) {
  let query = applyEmpresaScope(supabase
    .from("lead_lembretes")
    .select(`${camposLembrete},lead:lead_id (id,nome,telefone)`)
    .eq("estado", "ativo")
    .eq("tipo", "lembrete")
    .gte("data_lembrete", dataInicio)
    .order("data_lembrete", { ascending: true })
    .order("hora_lembrete", { ascending: true, nullsFirst: false }), empresaId);

  if (dataFim) query = query.lte("data_lembrete", dataFim);
  if (limite) query = query.limit(limite);
  if (usuarioId) query = query.eq("criado_por", usuarioId);

  return query;
}

export function queryAgendaAlertasAtribuicao(camposAlerta, limite = null, empresaId = null, usuarioId = null) {
  let query = applyEmpresaScope(supabase
    .from("lead_lembretes")
    .select(`${camposAlerta},lead:lead_id (id,nome,telefone)`)
    .eq("estado", "ativo")
    .eq("tipo", "atribuicao_lead")
    .order("criado_at", { ascending: false }), empresaId);

  if (limite) query = query.limit(limite);
  if (usuarioId) query = query.eq("criado_por", usuarioId);
  return query;
}

export function queryRiscoImoveis() {
  return supabase
    .from("estoque_nao_publicitado")
    .select([
      "id",
      "proprietario",
      "telefone",
      "tipologia",
      "zona",
      "valor_pretendido",
      "morada",
      "concelho",
      "distrito",
      "valor_pretendido",
      "cmi",
      "caderneta_predial",
      "plantas",
      "certificado_energetico",
      "cartao_cidadao"
    ].join(","));
}

export function queryRiscoFicheiros() {
  return supabase
    .from("imovel_ficheiros")
    .select("id,imovel_id");
}
