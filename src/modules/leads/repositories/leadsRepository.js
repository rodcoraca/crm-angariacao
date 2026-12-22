import { supabase } from "../../../supabase";
import { applyEmpresaScope, resolveEmpresaIdFromContext } from "../../../utils/empresaScope";

export function fetchLeadsByTipo(tipo, empresaId = null) {
  return applyEmpresaScope(supabase
    .from("leads")
    .select("id, nome, telefone, telefone_nao_disponivel, tipo, status, observacoes, agente_id, created_at, updated_at")
    .eq("tipo", tipo), empresaId)
    .order("created_at", { ascending: false });
}

export function fetchLeadById(leadId, empresaId = null) {
  return applyEmpresaScope(supabase
    .from("leads")
    .select("*")
    .eq("id", leadId), empresaId)
    .single();
}

export function fetchDashboardLeads(
  empresaId = null,
  { filters = {}, page = 1, pageSize = 20 } = {}
) {
  const safePageSize = Math.max(1, Number(pageSize) || 20);
  const safePage = Math.max(1, Number(page) || 1);
  const from = (safePage - 1) * safePageSize;
  const to = from + safePageSize - 1;

  let query = applyEmpresaScope(supabase
    .from("leads")
    .select("id, nome, telefone, telefone_nao_disponivel, tipo, status, origem, observacoes, agente_id, created_at, updated_at", { count: "exact" }), empresaId);

  if (filters.filtroTipo) query = query.eq("tipo", filters.filtroTipo);
  if (filters.filtroStatus) query = query.eq("status", filters.filtroStatus);
  if (filters.filtroUtilizador) query = query.eq("agente_id", filters.filtroUtilizador);

  const termo = String(filters.busca || "").trim();
  if (termo) {
    const termoSeguro = termo.replace(/[,%]/g, "").replace(/[%_]/g, "\\$&");
    if (termoSeguro) {
      query = query.or(`nome.ilike.%${termoSeguro}%,telefone.ilike.%${termoSeguro}%`);
    }
  }

  return query
    .order("created_at", { ascending: false })
    .range(from, to);
}

export function fetchLeadByTelefone(telefone, empresaId = null) {
  return applyEmpresaScope(supabase
    .from("leads")
    .select("id, telefone")
    .eq("telefone", telefone), empresaId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
}

export function fetchLeadByTelefoneExcludingId(leadId, telefone, empresaId = null) {
  return applyEmpresaScope(supabase
    .from("leads")
    .select("id, telefone")
    .neq("id", leadId)
    .eq("telefone", telefone), empresaId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
}

export function fetchLeadAgenteIds(empresaId = null) {
  return applyEmpresaScope(supabase
    .from("leads")
    .select("agente_id")
    .not("agente_id", "is", null), empresaId);
}

export function fetchProviderLeadByCrmLeadId(leadId, empresaId = null) {
  return applyEmpresaScope(supabase
    .from("empresa_provider_listings")
    .select("provider_lead_id, is_active, is_private_owner_override, provider_leads(id, url, provider, external_id, imported_at, published_at, score, status, is_private_owner)")
    .eq("crm_lead_id", leadId), empresaId)
    .maybeSingle();
}

export function updateLeadById(leadId, payload, empresaId = null) {
  return applyEmpresaScope(supabase
    .from("leads")
    .update(payload)
    .eq("id", leadId), empresaId);
}

export async function fetchLeadAuditHistory(leadId, empresaId = null) {
  const rows = [];
  const pageSize = 500;
  const quotedLeadId = JSON.stringify(String(leadId));
  for (let offset = 0; ; offset += pageSize) {
    const result = await applyEmpresaScope(supabase
      .from("audit_logs")
      .select("id,created_at,user_id,event_type,status,modulo,entidade,entidade_id,metadata")
      .in("modulo", ["leads", "lead_lembretes"])
      .eq("status", "success")
      .or(`entidade_id.eq.${quotedLeadId},metadata->>leadId.eq.${quotedLeadId},metadata->payload->>leadId.eq.${quotedLeadId}`), empresaId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + pageSize - 1);
    if (result.error) return { data: null, error: result.error };
    rows.push(...(result.data || []));
    if (!result.data || result.data.length < pageSize) return { data: rows, error: null };
  }
}

export function fetchAuditActorProfiles(empresaId = null) {
  return applyEmpresaScope(supabase
    .from("usuarios")
    .select("id,auth_user_id,nome,apelido,email"), empresaId);
}

export function insertLead(payload) {
  return supabase
    .from("leads")
    .insert([payload])
    .select("id")
    .single();
}

export function fetchAgentesAtivos(currentUser) {
  const empresaId = resolveEmpresaIdFromContext(currentUser);

  return applyEmpresaScope(
    supabase
      .from("usuarios")
      .select("id,nome,email,ativo")
      .eq("ativo", true),
    empresaId
  ).order("nome", { ascending: true });
}
