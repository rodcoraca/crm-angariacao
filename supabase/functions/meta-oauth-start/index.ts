import { createClient } from "npm:@supabase/supabase-js";
import {
  buildMetaOAuthState,
  sha256Hex
} from "../_shared/metaOAuth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

const META_SCOPES = [
  "pages_show_list",
  "pages_read_engagement",
  "pages_manage_ads",
  "leads_retrieval",
  "ads_management"
];

function jsonResponse(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" }
  });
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
  const anonKey =
    Deno.env.get("SUPABASE_ANON_KEY") ||
    Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ||
    "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const metaAppId = Deno.env.get("META_APP_ID") || "";
  const metaRedirectUri = Deno.env.get("META_OAUTH_REDIRECT_URI") || "";
  const stateSecret = Deno.env.get("META_OAUTH_STATE_SECRET") || "";
  const graphVersion = Deno.env.get("META_GRAPH_API_VERSION") || "v27.0";

  if (!token || !supabaseUrl || !anonKey || !serviceRoleKey) {
    return jsonResponse(401, { ok: false, error: "authentication_unavailable" });
  }
  if (!metaAppId || !metaRedirectUri || !stateSecret) {
    return jsonResponse(500, { ok: false, error: "meta_oauth_configuration_missing" });
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  const { data: authData, error: authError } =
    await authClient.auth.getUser(token);
  if (authError || !authData.user) {
    return jsonResponse(401, { ok: false, error: "unauthorized" });
  }

  const { data: profile, error: profileError } = await adminClient
    .from("usuarios")
    .select("id,empresa_id,ativo,account_status")
    .eq("auth_user_id", authData.user.id)
    .maybeSingle();

  if (
    profileError ||
    !profile ||
    profile.ativo !== true ||
    String(profile.account_status || "").trim().toLowerCase() !== "active"
  ) {
    return jsonResponse(403, { ok: false, error: "profile_not_authorized" });
  }

  const empresaId = String(profile.empresa_id || "").trim();
  if (!empresaId) {
    return jsonResponse(403, { ok: false, error: "company_not_authorized" });
  }

  const { data: allowed, error: permissionError } =
    await adminClient.rpc("osflow_has_permission", {
      p_permission_code: "marketing.platforms.create",
      p_empresa_id: empresaId,
      p_actor_auth_user_id: authData.user.id
    });

  console.log("[OAuthPermission] rpc_result", {
    hasPermissionError: Boolean(permissionError),
    permissionErrorCode: permissionError?.code || null,
    allowed: allowed === true,
    reason: permissionError
      ? "rpc_error"
      : allowed === true
        ? "authorized"
        : "rpc_denied"
  });

  if (permissionError || allowed !== true) {
    return jsonResponse(403, { ok: false, error: "permission_denied" });
  }

  const nonce = crypto.randomUUID();
  const nonceHash = await sha256Hex(nonce);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const redirectUriHash = await sha256Hex(metaRedirectUri);

  const { error: stateError } = await adminClient
    .from("marketing_oauth_states")
    .insert([{
      nonce_hash: nonceHash,
      empresa_id: empresaId,
      actor_auth_user_id: authData.user.id,
      redirect_uri_hash: redirectUriHash,
      expires_at: expiresAt
    }]);

  if (stateError) {
    return jsonResponse(500, { ok: false, error: "oauth_state_create_failed" });
  }

  const state = await buildMetaOAuthState(stateSecret, {
    nonce,
    empresaId,
    actorAuthUserId: authData.user.id,
    expiresAt,
    redirectUri: metaRedirectUri
  });

  const authorizationUrl = new URL(
    `https://www.facebook.com/${graphVersion}/dialog/oauth`
  );
  authorizationUrl.searchParams.set("client_id", metaAppId);
  authorizationUrl.searchParams.set("redirect_uri", metaRedirectUri);
  authorizationUrl.searchParams.set("state", state);
  authorizationUrl.searchParams.set("scope", META_SCOPES.join(","));
  authorizationUrl.searchParams.set("response_type", "code");

  return jsonResponse(200, {
    ok: true,
    authorizationUrl: authorizationUrl.toString()
  });
});
