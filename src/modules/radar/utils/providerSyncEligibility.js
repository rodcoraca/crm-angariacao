export function isProviderEligible(status) {
  return Boolean(status?.canSync) && !Boolean(status?.sync_running);
}

export function getEligibleProviders(providerCodes, statuses) {
  const normalizedStatuses = statuses || {};
  return (providerCodes || [])
    .map((providerCode) => String(providerCode || "").trim().toLowerCase())
    .filter((providerCode) => providerCode && providerCode !== "idealista")
    .filter((providerCode) => isProviderEligible(normalizedStatuses[providerCode]));
}
