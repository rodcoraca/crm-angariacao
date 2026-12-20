import { createClient } from "npm:@supabase/supabase-js";
import {
  sha256Hex,
  verifyMetaOAuthState
} from "../_shared/metaOAuth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS"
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

async function graphGet(
  graphVersion: string,
  path: string,
  accessToken: string,
  fields?: string
) {
  const url = new URL(`https://graph.facebook.com/${graphVersion}${path}`);
  url.searchParams.set("access_token", accessToken);
  if (fields) url.searchParams.set("fields", fields);

  const response = await fetch(url.toString());
  const body = await response.json().catch(() => ({} as Record<string, unknown>));
  if (!response.ok) {
    throw new Error(
      text(body?.error?.message) ||
      `meta_graph_request_failed:${response.status}`
    );
  }
  return body;
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }
  if (request.method !== "GET") {
    return jsonResponse(405, { ok: false, error: "method_not_allowed" });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const metaAppId = Deno.env.get("META_APP_ID") || "";
  const metaAppSecret = Deno.env.get("META_APP_SECRET") || "";
  const metaRedirectUri = Deno.env.get("META_OAUTH_REDIRECT_URI") || "";
  const metaAppRedirectUri =
    Deno.env.get("META_OAUTH_APP_REDIRECT_URI") ||
    "https://app.osflow.pt/?meta_oauth=connected";
  const stateSecret = Deno.env.get("META_OAUTH_STATE_SECRET") || "";
  const graphVersion = Deno.env.get("META_GRAPH_API_VERSION") || "v27.0";

  if (
    !supabaseUrl ||
    !serviceRoleKey ||
    !metaAppId ||
    !metaAppSecret ||
    !metaRedirectUri ||
    !stateSecret
  ) {
    return jsonResponse(500, { ok: false, error: "meta_oauth_configuration_missing" });
  }

  const query = new URL(request.url).searchParams;
  const state = text(query.get("state"));
  const code = text(query.get("code"));
  const metaError = text(query.get("error"));

  if (metaError) {
    return Response.redirect(metaAppRedirectUri, 302);
  }
  if (!state || !code) {
    return jsonResponse(400, { ok: false, error: "missing_oauth_callback_context" });
  }

  const payload = await verifyMetaOAuthState(stateSecret, state);
  if (!payload) {
    return jsonResponse(400, { ok: false, error: "invalid_oauth_state" });
  }

  if (
    text(payload.redirectUri) !== metaRedirectUri ||
    text(payload.empresaId) === "" ||
    text(payload.actorAuthUserId) === "" ||
    text(payload.nonce) === ""
  ) {
    return jsonResponse(400, { ok: false, error: "invalid_oauth_state_context" });
  }

  const expiresAt = new Date(payload.expiresAt);
  if (
    Number.isNaN(expiresAt.getTime()) ||
    expiresAt.getTime() <= Date.now()
  ) {
    return jsonResponse(400, { ok: false, error: "oauth_state_expired" });
  }

  const nonceHash = await sha256Hex(payload.nonce);
  const redirectUriHash = await sha256Hex(metaRedirectUri);
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  const { data: consumedStateId, error: consumeError } =
    await adminClient.rpc("consume_marketing_oauth_state", {
      p_nonce_hash: nonceHash,
      p_empresa_id: payload.empresaId,
      p_actor_auth_user_id: payload.actorAuthUserId,
      p_redirect_uri_hash: redirectUriHash
    });

  if (consumeError || !consumedStateId) {
    return jsonResponse(409, { ok: false, error: "oauth_state_already_used_or_invalid" });
  }

  const { data: profile, error: profileError } = await adminClient
    .from("usuarios")
    .select("id,empresa_id,ativo,account_status")
    .eq("auth_user_id", payload.actorAuthUserId)
    .maybeSingle();

  if (
    profileError ||
    !profile ||
    profile.ativo !== true ||
    String(profile.account_status || "").trim().toLowerCase() !== "active" ||
    String(profile.empresa_id || "") !== payload.empresaId
  ) {
    return jsonResponse(403, { ok: false, error: "profile_not_authorized" });
  }

  const { data: allowed, error: permissionError } =
    await adminClient.rpc("osflow_has_permission", {
      p_permission_code: "marketing.platforms.create",
      p_empresa_id: payload.empresaId,
      p_actor_auth_user_id: payload.actorAuthUserId
    });

  if (permissionError || allowed !== true) {
    return jsonResponse(403, { ok: false, error: "permission_not_authorized" });
  }

  try {
    const exchangeUrl = new URL(
      `https://graph.facebook.com/${graphVersion}/oauth/access_token`
    );
    exchangeUrl.searchParams.set("client_id", metaAppId);
    exchangeUrl.searchParams.set("client_secret", metaAppSecret);
    exchangeUrl.searchParams.set("redirect_uri", metaRedirectUri);
    exchangeUrl.searchParams.set("code", code);

    const exchangeResponse = await fetch(exchangeUrl.toString());
    const exchangeBody =
      await exchangeResponse.json().catch(() => ({} as Record<string, unknown>));
    if (!exchangeResponse.ok) {
      throw new Error("meta_code_exchange_failed");
    }

    const shortLivedToken = text(exchangeBody?.access_token);
    if (!shortLivedToken) {
      throw new Error("meta_access_token_missing");
    }

    const longLivedUrl = new URL(
      `https://graph.facebook.com/${graphVersion}/oauth/access_token`
    );
    longLivedUrl.searchParams.set("grant_type", "fb_exchange_token");
    longLivedUrl.searchParams.set("client_id", metaAppId);
    longLivedUrl.searchParams.set("client_secret", metaAppSecret);
    longLivedUrl.searchParams.set("fb_exchange_token", shortLivedToken);

    const longLivedResponse = await fetch(longLivedUrl.toString());
    const longLivedBody =
      await longLivedResponse.json().catch(() => ({} as Record<string, unknown>));
    if (!longLivedResponse.ok) {
      throw new Error("meta_long_lived_exchange_failed");
    }

    const userAccessToken =
      text(longLivedBody?.access_token) || shortLivedToken;

    const me = await graphGet(
      graphVersion,
      "/me",
      userAccessToken,
      "id,name"
    ) as Record<string, unknown>;

    const userId = text(me.id);
    if (!userId) {
      throw new Error("meta_user_not_resolved");
    }

    const accounts = await graphGet(
      graphVersion,
      "/me/accounts",
      userAccessToken,
      "id,name,access_token,tasks"
    ) as Record<string, unknown>;

    const pages = Array.isArray(accounts.data)
      ? accounts.data as Array<Record<string, unknown>>
      : [];

    const integrations: Array<{ id: string; name: string; token: string }> = [];

    for (const page of pages) {
      const pageId = text(page.id);
      const pageName = text(page.name) || `Meta Page ${pageId}`;
      const pageToken = text(page.access_token);
      if (!pageId || !pageToken) continue;
      integrations.push({ id: pageId, name: pageName, token: pageToken });
    }

    if (integrations.length === 0) {
      const noPagesUrl = new URL(metaAppRedirectUri);
      noPagesUrl.searchParams.set("meta_oauth", "no_pages");
      return Response.redirect(noPagesUrl.toString(), 302);
    }

    for (const integration of integrations) {
      const { data: existing, error: existingError } = await adminClient
        .from("marketing_integrations")
        .select("id,credential_secret_id")
        .eq("empresa_id", payload.empresaId)
        .eq("provider", "meta")
        .eq("external_account_id", integration.id)
        .maybeSingle();
      if (existingError) throw existingError;

      let integrationId = existing?.id || null;

      if (integrationId) {
        const { error: updateError } = await adminClient
          .from("marketing_integrations")
          .update({
            account_name: integration.name,
            updated_at: new Date().toISOString(),
            last_error_code: null
          })
          .eq("id", integrationId)
          .eq("empresa_id", payload.empresaId);
        if (updateError) throw updateError;
      } else {
        const { data: inserted, error: insertError } = await adminClient
          .from("marketing_integrations")
          .insert([{
            empresa_id: payload.empresaId,
            provider: "meta",
            external_account_id: integration.id,
            account_name: integration.name,
            status: "connected",
            credential_secret_id: null,
            connected_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            created_at: new Date().toISOString()
          }])
          .select("id")
          .maybeSingle();
        if (insertError || !inserted?.id) {
          throw insertError || new Error("meta_integration_create_failed");
        }
        integrationId = inserted.id;
      }

      if (existing?.credential_secret_id) {
        const { data: updated, error: vaultError } =
          await adminClient.rpc("marketing_vault_update_secret", {
            p_empresa_id: payload.empresaId,
            p_integration_id: integrationId,
            p_secret_id: existing.credential_secret_id,
            p_secret: integration.token,
            p_name: `Meta OAuth ${integration.name}`,
            p_description: "Meta access token stored by OSFlow OAuth"
          });
        if (vaultError || updated !== true) {
          throw vaultError || new Error("meta_vault_update_failed");
        }
      } else {
        const { data: secretId, error: vaultError } =
          await adminClient.rpc("marketing_vault_create_secret", {
            p_empresa_id: payload.empresaId,
            p_integration_id: integrationId,
            p_secret: integration.token,
            p_name: `Meta OAuth ${integration.name}`,
            p_description: "Meta access token stored by OSFlow OAuth"
          });
        if (vaultError || !secretId) {
          throw vaultError || new Error("meta_vault_create_failed");
        }
      }

      const { error: statusError } = await adminClient
        .from("marketing_integrations")
        .update({
          status: "connected",
          connected_at: new Date().toISOString(),
          disconnected_at: null,
          updated_at: new Date().toISOString(),
          last_error_code: null
        })
        .eq("id", integrationId)
        .eq("empresa_id", payload.empresaId);
      if (statusError) throw statusError;
    }

    return Response.redirect(metaAppRedirectUri, 302);
  } catch (_error) {
    const errorUrl = new URL(metaAppRedirectUri);
    errorUrl.searchParams.set("meta_oauth", "error");
    return Response.redirect(
      errorUrl.toString(),
      302
    );
  }
});
