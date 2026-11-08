import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};

const PROVIDER_FUNCTION = "/functions/v1/provider-availability-check";
const LEASE_MS = 90_000;
const HEARTBEAT_MS = 20_000;
const PROVIDERS = ["imovirtual", "custojusto", "olx"] as const;

type Provider = typeof PROVIDERS[number];

interface SchedulerClaim {
  acquired: boolean;
  reason?: string;
  provider?: Provider;
  cursor_id?: string | null;
  cycle_id?: string;
  lease_expires_at?: string;
}

interface AvailabilityResult {
  success: boolean;
  provider?: string;
  run_id?: string;
  checked?: number;
  available?: number;
  inactivated?: number;
  inconclusive?: number;
  errors?: number;
  next_cursor?: string | null;
}

function jsonResponse(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: corsHeaders
  });
}

function tokenFromRequest(request: Request) {
  const value = request.headers.get("Authorization") || "";
  return value.replace(/^Bearer\s+/i, "").trim();
}

async function isAuthorized(
  client: SupabaseClient,
  token: string,
  serviceRoleKey: string
): Promise<boolean> {
  if (token && token === serviceRoleKey) return true;
  if (!token) return false;

  const { data: callerData, error: callerError } = await client.auth.getUser(token);

  if (callerError || !callerData?.user?.id) return false;

  const { data: roles, error: rolesError } = await client
    .from("user_roles")
    .select("empresa_id,roles(code)")
    .eq("user_id", callerData.user.id);

  if (rolesError) return false;

  return (roles || []).some((row: any) => {
    if (row?.empresa_id) return false;

    const assignedRoles = Array.isArray(row?.roles)
      ? row.roles
      : row?.roles
        ? [row.roles]
        : [];

    return assignedRoles.some((role: any) =>
      String(role?.code || "").trim().toUpperCase() === "ADMIN"
    );
  });
}

async function claimScheduler(
  client: SupabaseClient,
  owner: string
): Promise<SchedulerClaim> {
  const now = Date.now();

  const { data, error } = await client.rpc(
    "claim_provider_availability_scheduler",
    {
      p_owner: owner,
      p_lease_until: new Date(now + LEASE_MS).toISOString()
    }
  );

  if (error) throw error;

  if (!data || typeof data !== "object") {
    throw new Error("invalid_scheduler_claim_response");
  }

  return data as SchedulerClaim;
}

async function heartbeat(
  client: SupabaseClient,
  owner: string
): Promise<boolean> {
  const now = Date.now();

  const { data, error } = await client.rpc(
    "heartbeat_provider_availability_scheduler",
    {
      p_owner: owner,
      p_lease_until: new Date(now + LEASE_MS).toISOString()
    }
  );

  if (error) {
    console.error("[provider-availability-scheduler] heartbeat_error", {
      message: error.message
    });
    return false;
  }

  return data === true;
}

async function releaseScheduler(
  client: SupabaseClient,
  owner: string
): Promise<void> {
  const { data, error } = await client.rpc(
    "release_provider_availability_scheduler",
    { p_owner: owner }
  );

  if (error || data !== true) {
    console.error("[provider-availability-scheduler] release_failed", {
      message: error?.message || "scheduler_lease_not_released"
    });
  }
}

function validateAvailabilityResult(
  result: AvailabilityResult,
  provider: Provider
): void {
  if (result?.success !== true) {
    throw new Error("availability_check_not_successful");
  }

  if (result.provider !== provider) {
    throw new Error("availability_provider_mismatch");
  }

  if (!result.run_id) {
    throw new Error("availability_run_id_missing");
  }

  for (const key of [
    "checked",
    "available",
    "inactivated",
    "inconclusive",
    "errors"
  ] as const) {
    const value = result[key];

    if (
      typeof value !== "number" ||
      !Number.isInteger(value) ||
      value < 0
    ) {
      throw new Error(`invalid_availability_result_${key}`);
    }
  }

  if (
    typeof result.checked !== "number" ||
    result.checked > 50
  ) {
    throw new Error("availability_batch_exceeded_limit");
  }

  const classifiedCount =
    Number(result.available) +
    Number(result.inactivated) +
    Number(result.inconclusive) +
    Number(result.errors);

  if (result.checked !== classifiedCount) {
    throw new Error("availability_result_count_mismatch");
  }

  if (result.next_cursor !== null && typeof result.next_cursor !== "string") {
    throw new Error("invalid_availability_cursor");
  }

  if (
    result.next_cursor !== null &&
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      result.next_cursor
    )
  ) {
    throw new Error("invalid_availability_cursor_format");
  }
}

async function executeAvailabilityBatch(
  supabaseUrl: string,
  serviceRoleKey: string,
  provider: Provider,
  cursor: string | null,
  signal: AbortSignal
): Promise<AvailabilityResult> {
  const response = await fetch(
    `${supabaseUrl}${PROVIDER_FUNCTION}`,
    {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${serviceRoleKey}`,
        "apikey": serviceRoleKey
      },
      body: JSON.stringify({
        provider,
        after_id: cursor || undefined
      })
    }
  );

  const responseText = await response.text();

  if (!response.ok) {
    throw new Error(
      `availability_http_${response.status}: ${responseText.slice(0, 300)}`
    );
  }

  let result: AvailabilityResult;

  try {
    result = JSON.parse(responseText);
  } catch {
    throw new Error("availability_invalid_json_response");
  }

  validateAvailabilityResult(result, provider);

  return result;
}

async function advanceProgress(
  client: SupabaseClient,
  owner: string,
  provider: Provider,
  cycleId: string,
  result: AvailabilityResult
) {
  const completed = result.next_cursor === null;

  const { data, error } = await client.rpc(
    "advance_provider_availability_scheduler",
    {
      p_owner: owner,
      p_provider: provider,
      p_cycle_id: cycleId,
      p_next_cursor: result.next_cursor,
      p_provider_completed: completed
    }
  );

  if (error) throw error;

  if (!data || data.success !== true) {
    throw new Error("scheduler_progress_not_persisted");
  }

  return data;
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", {
      status: 200,
      headers: corsHeaders
    });
  }

  if (request.method !== "POST") {
    return jsonResponse(405, {
      success: false,
      error: "method_not_allowed"
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse(500, {
      success: false,
      error: "missing_runtime_secrets"
    });
  }

  const client = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  });

  const token = tokenFromRequest(request);

  if (!(await isAuthorized(client, token, serviceRoleKey))) {
    return jsonResponse(401, {
      success: false,
      error: "unauthorized"
    });
  }

  const owner = crypto.randomUUID();
  let claimed = false;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let heartbeatPromise: Promise<void> | null = null;
  let leaseLost = false;
  let batchRequestStarted = false;

  const abortController = new AbortController();
  const getHeartbeatPromise = (): Promise<void> | null =>
    heartbeatPromise;

  try {
    const claim = await claimScheduler(client, owner);

    if (!claim.acquired) {
      return jsonResponse(200, {
        success: true,
        skipped: true,
        reason: claim.reason || "scheduler_not_acquired"
      });
    }

    claimed = true;

    const provider = claim.provider;
    const cycleId = claim.cycle_id;
    const cursor = claim.cursor_id || null;

    if (
      !provider ||
      !PROVIDERS.includes(provider) ||
      !cycleId
    ) {
      throw new Error("invalid_scheduler_claim_payload");
    }

    console.log("[provider-availability-scheduler] batch_started", {
      provider,
      cursor,
      cycleId
    });

    heartbeatTimer = setInterval(() => {
      if (heartbeatPromise || leaseLost) return;

      heartbeatPromise = heartbeat(client, owner)
        .then((owned) => {
          if (!owned) {
            leaseLost = true;
            abortController.abort();
          }
        })
        .catch((error) => {
          console.error(
            "[provider-availability-scheduler] heartbeat_exception",
            error
          );
          leaseLost = true;
          abortController.abort();
        })
        .finally(() => {
          heartbeatPromise = null;
        });
    }, HEARTBEAT_MS);

    batchRequestStarted = true;

    const result = await executeAvailabilityBatch(
      supabaseUrl,
      serviceRoleKey,
      provider,
      cursor,
      abortController.signal
    );

    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }

    if (heartbeatPromise) {
      await heartbeatPromise;
    }

    if (leaseLost) {
      throw new Error("scheduler_lease_lost");
    }

    const progress = await advanceProgress(
      client,
      owner,
      provider,
      cycleId,
      result
    );

    claimed = false;

    console.log("[provider-availability-scheduler] batch_completed", {
      provider,
      checked: result.checked,
      available: result.available,
      inactivated: result.inactivated,
      inconclusive: result.inconclusive,
      errors: result.errors,
      nextCursor: result.next_cursor,
      providerCompleted: progress.provider_completed,
      cycleCompleted: progress.cycle_completed
    });

    return jsonResponse(200, {
      success: true,
      provider,
      cycle_id: cycleId,
      run_id: result.run_id,
      checked: result.checked,
      available: result.available,
      inactivated: result.inactivated,
      inconclusive: result.inconclusive,
      errors: result.errors,
      next_cursor: result.next_cursor,
      provider_completed: progress.provider_completed,
      cycle_completed: progress.cycle_completed
    });

  } catch (error) {
    const message = String(
      error instanceof Error ? error.message : error
    ).slice(0, 500);

    console.error("[provider-availability-scheduler] failed", {
      owner,
      error: message
    });

    return jsonResponse(500, {
      success: false,
      error: "provider_availability_scheduler_failed",
      message
    });

  } finally {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
    }

    const pendingHeartbeat = getHeartbeatPromise();

    if (pendingHeartbeat) {
      await pendingHeartbeat.catch(() => undefined);
    }

    if (claimed && !leaseLost && !batchRequestStarted) {
      await releaseScheduler(client, owner);
    }
  }
});
