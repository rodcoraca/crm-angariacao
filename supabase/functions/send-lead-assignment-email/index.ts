import { createClient } from "npm:@supabase/supabase-js";
import { NotificationService } from "../_shared/notifications/NotificationService.ts";
import { buildLeadAssignmentNotification } from "../_shared/notifications/templates/leadAssignment.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

function jsonResponse(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" }
  });
}

function text(value: unknown) {
  return String(value || "").trim();
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return jsonResponse(405, { ok: false, error: "method_not_allowed" });
  }

  const authorization = request.headers.get("Authorization") || "";
  const token = authorization.replace(/^Bearer\s+/i, "").trim();
  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

  if (!token || !supabaseUrl || !anonKey || !serviceRoleKey) {
    return jsonResponse(401, { ok: false, error: "authentication_unavailable" });
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user) {
    return jsonResponse(401, { ok: false, error: "unauthorized" });
  }

  const body = await request.json().catch(() => ({} as Record<string, unknown>));
  const leadId = text(body?.leadId);
  const alertId = text(body?.alertId);
  const responsavelId = text(body?.responsavelId);

  if (!leadId || !alertId || !responsavelId) {
    return jsonResponse(400, { ok: false, error: "missing_assignment_context" });
  }

  const { data: callerProfile, error: callerError } = await adminClient
    .from("usuarios")
    .select("id,empresa_id,ativo,account_status")
    .eq("auth_user_id", authData.user.id)
    .maybeSingle();
  if (
    callerError ||
    !callerProfile ||
    callerProfile.ativo !== true ||
    String(callerProfile.account_status || "").toLowerCase() !== "active"
  ) {
    return jsonResponse(403, { ok: false, error: "profile_not_authorized" });
  }

  const { data: alert, error: alertError } = await adminClient
    .from("lead_lembretes")
    .select("id,lead_id,empresa_id,criado_por,tipo,estado")
    .eq("id", alertId)
    .eq("lead_id", leadId)
    .eq("criado_por", responsavelId)
    .eq("empresa_id", callerProfile.empresa_id)
    .eq("tipo", "atribuicao_lead")
    .eq("estado", "ativo")
    .eq("estado", "ativo")
    .maybeSingle();
  if (alertError || !alert) {
    return jsonResponse(404, { ok: false, error: "assignment_alert_not_found" });
  }

  const { data: lead, error: leadError } = await adminClient
    .from("leads")
    .select("id,nome,origem,agente_id,empresa_id")
    .eq("id", leadId)
    .eq("empresa_id", callerProfile.empresa_id)
    .maybeSingle();
  if (leadError || !lead) {
    return jsonResponse(404, { ok: false, error: "lead_not_found" });
  }
  if (String(lead.agente_id || "") !== responsavelId) {
    return jsonResponse(409, { ok: false, error: "responsavel_mismatched" });
  }

  const { data: responsible, error: responsibleError } = await adminClient
    .from("usuarios")
    .select("id,nome,apelido,email,empresa_id,ativo,account_status")
    .eq("id", responsavelId)
    .eq("empresa_id", callerProfile.empresa_id)
    .maybeSingle();
  if (
    responsibleError ||
    !responsible ||
    responsible.ativo !== true ||
    String(responsible.account_status || "").toLowerCase() !== "active"
  ) {
    return jsonResponse(404, { ok: false, error: "responsavel_not_available" });
  }

  const email = text(responsible.email).toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonResponse(422, { ok: false, error: "responsavel_email_invalid" });
  }

  const responsibleName = [text(responsible.nome), text(responsible.apelido)].filter(Boolean).join(" ");
  const notification = buildLeadAssignmentNotification({
    leadName: text(lead.nome),
    leadId,
    responsavelName: responsibleName,
    responsavelId,
    origem: lead.origem,
    alertId,
    recipient: email
  });

  const result = await NotificationService.send({
    ...notification,
    empresaId: callerProfile.empresa_id
  }, { adminClient });

  return jsonResponse(result.ok ? 200 : 502, {
    ok: result.ok,
    alreadyNotified: (result as any).alreadyNotified === true,
    queueId: result.queueId,
    provider: result.provider,
    error: result.error || null,
    alertId,
    leadId,
    responsavelId
  });
});
