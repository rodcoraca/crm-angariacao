import { avaliarOportunidade, calcularScoreInteligente } from "./radarScoreService";

describe("radarScoreService", () => {
  const now = new Date("2026-12-13T12:00:00.000Z");

  it("prioritises recent active private listings with identifiable owners", () => {
    const result = avaliarOportunidade({
      is_private_owner: true,
      provider_active: true,
      owner_name: "Maria Silva",
      published_at: "2026-12-10T12:00:00.000Z",
      last_seen_at: "2026-12-12T12:00:00.000Z"
    }, { now });

    expect(result.score).toBe(95);
    expect(result.classification).toBe("Prioritária");
    expect(result.daysOnMarket).toBe(3);
    expect(result.signals).toHaveLength(5);
    expect(result.nextAction).toMatch(/abordagem ao proprietário/i);
  });

  it("does not score inactive listings as prospecting opportunities", () => {
    const result = avaliarOportunidade({
      is_private_owner: true,
      provider_active: false,
      is_inactive: true
    }, { now });

    expect(result.score).toBe(0);
    expect(result.classification).toBe("Inativa");
    expect(result.nextAction).toMatch(/Não contactar/i);
  });

  it("uses available listing dates and avoids a score when publication date is unknown", () => {
    const result = avaliarOportunidade({
      is_private_owner: true,
      provider_active: true,
      owner_name: "N/A"
    }, { now });

    expect(result.score).toBe(50);
    expect(result.daysOnMarket).toBeNull();
  });

  it("preserves the legacy score calculation used by provider integrations", () => {
    const score = calcularScoreInteligente({
      is_private_owner: true,
      distrito: "Porto",
      owner_name: "Maria Silva",
      created_at_first: "2026-12-13T10:00:00.000Z"
    }, { now });

    expect(score).toBe(100);
  });
});
