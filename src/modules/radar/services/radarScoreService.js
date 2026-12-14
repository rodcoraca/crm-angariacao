function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function parseDate(value) {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function daysBetween(start, end) {
  if (!start || !end || end.getTime() < start.getTime()) return null;
  return Math.floor((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000));
}

/**
 * Avalia a oportunidade com base apenas em sinais que já existem no Radar.
 * Não representa uma avaliação de mercado nem substitui uma análise do consultor.
 */
export function avaliarOportunidade(opportunity = {}, options = {}) {
  const now = options.now ? new Date(options.now) : new Date();
  const publishedAt = parseDate(
    opportunity?.published_at || opportunity?.created_at_first || opportunity?.publicado_em
  );
  const lastSeenAt = parseDate(opportunity?.last_seen_at);
  const daysOnMarket = daysBetween(publishedAt, now);
  const daysSinceLastSeen = daysBetween(lastSeenAt, now);
  const inactive = opportunity?.is_inactive === true || opportunity?.provider_active === false;
  const imported = opportunity?.imported === true
    || String(opportunity?.estado || "").toLowerCase().includes("importado");
  const isPrivate = opportunity?.is_private_owner === true;
  const hasOwner = Boolean(
    String(opportunity?.owner_name || "").trim()
    && !["n/a", "na", "desconhecido"].includes(String(opportunity.owner_name).trim().toLowerCase())
  );

  const signals = [];
  let score = 0;

  if (inactive) {
    return {
      score: 0,
      classification: "Inativa",
      daysOnMarket,
      daysSinceLastSeen,
      signals: ["Anúncio assinalado como inativo"],
      nextAction: "Não contactar com base neste anúncio. Confirmar se o imóvel continua disponível."
    };
  }

  if (isPrivate) {
    score += 35;
    signals.push("Anunciante identificado como particular (+35)");
  } else {
    signals.push("Anunciante não identificado como particular");
  }

  if (daysOnMarket !== null && daysOnMarket <= 7) {
    score += 25;
    signals.push("Anúncio publicado há 7 dias ou menos (+25)");
  } else if (daysOnMarket !== null && daysOnMarket <= 30) {
    score += 15;
    signals.push("Anúncio publicado há menos de 30 dias (+15)");
  } else if (daysOnMarket !== null) {
    signals.push("Anúncio com mais de 30 dias no mercado");
  }

  if (opportunity?.provider_active === true) {
    score += 15;
    signals.push("Anúncio confirmado como ativo (+15)");
  }

  if (hasOwner) {
    score += 10;
    signals.push("Nome do anunciante disponível (+10)");
  }

  if (daysSinceLastSeen !== null && daysSinceLastSeen <= 3) {
    score += 10;
    signals.push("Anúncio observado nos últimos 3 dias (+10)");
  }

  score = clamp(Math.round(score), 0, 95);
  const classification = score >= 70
    ? "Prioritária"
    : score >= 45
      ? "Relevante"
      : "Por analisar";

  let nextAction = "Validar os dados do anúncio e avaliar o enquadramento na carteira.";
  if (imported) {
    nextAction = "Consultar o lead no CRM e registar a próxima ação comercial.";
  } else if (isPrivate) {
    nextAction = "Verificar a disponibilidade e preparar uma abordagem ao proprietário.";
  } else if (daysOnMarket !== null && daysOnMarket > 30) {
    nextAction = "Confirmar se o imóvel continua disponível e investigar a motivação do anunciante.";
  }

  return {
    score,
    classification,
    daysOnMarket,
    daysSinceLastSeen,
    signals: signals.length ? signals : ["Dados insuficientes para identificar sinais comerciais."],
    nextAction
  };
}

// Mantém-se a fórmula histórica para os fluxos de providers que já a utilizam.
export function calcularScoreInteligente(opportunity, options = {}) {
  const now = options.now || new Date();
  const publishedAt = parseDate(opportunity?.created_at_first);
  const ageDays = daysBetween(publishedAt, now);
  let total = opportunity?.is_private_owner === true ? 50 : -20;

  if (ageDays === 0) total += 25;
  else if (ageDays !== null && ageDays <= 7) total += 15;

  if (String(opportunity?.distrito || "").trim().toLowerCase() === "porto") total += 15;
  if (String(opportunity?.owner_name || "").trim()) total += 10;

  return clamp(Math.round(total), 0, 100);
}

export function recalcularOpportunityScore(opportunity, options = {}) {
  return {
    ...opportunity,
    score: calcularScoreInteligente(opportunity, options)
  };
}
