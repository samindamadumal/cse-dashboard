export type RatioKey =
  | "pe"
  | "pbv"
  | "roe_pct"
  | "roa_pct"
  | "debt_to_equity"
  | "current_ratio"
  | "fcf_per_share";

const SECTOR_THRESHOLDS: Record<
  string,
  Record<RatioKey, readonly [good: number, warn: number, lowerIsBetter: boolean]>
> = {
  PLANTATION: {
    pe: [6.0, 12.0, true],
    pbv: [0.8, 1.5, true],
    roe_pct: [15.0, 8.0, false],
    roa_pct: [8.0, 4.0, false],
    debt_to_equity: [0.3, 0.8, true],
    current_ratio: [1.5, 1.0, false],
    fcf_per_share: [15.0, 5.0, false],
  },
  MANUFACTURING: {
    pe: [8.0, 15.0, true],
    pbv: [1.0, 2.0, true],
    roe_pct: [15.0, 8.0, false],
    roa_pct: [8.0, 4.0, false],
    debt_to_equity: [0.5, 1.0, true],
    current_ratio: [1.5, 1.0, false],
    fcf_per_share: [12.0, 4.0, false],
  },
  BANKING: {
    pe: [5.0, 9.0, true],
    pbv: [0.6, 1.2, true],
    roe_pct: [16.0, 10.0, false],
    roa_pct: [1.5, 0.8, false],
    debt_to_equity: [6.0, 10.0, true],
    current_ratio: [1.0, 0.8, false],
    fcf_per_share: [10.0, 3.0, false],
  },
  DEFAULT: {
    pe: [8.0, 15.0, true],
    pbv: [1.0, 2.0, true],
    roe_pct: [15.0, 8.0, false],
    roa_pct: [7.0, 3.0, false],
    debt_to_equity: [0.5, 1.0, true],
    current_ratio: [1.5, 1.0, false],
    fcf_per_share: [12.0, 4.0, false],
  },
};

function normalizeTier(tier?: string | null): "good" | "fair" | "bad" | null {
  if (!tier) return null;
  const key = tier.trim().toLowerCase().replace(/[\s_-]+/g, "_");
  if (key === "dark_green_1" || key === "good" || key === "strong") return "good";
  if (key === "light_yellow_1" || key === "fair" || key === "watch") return "fair";
  if (key === "light_red_berry_1" || key === "bad" || key === "caution") return "bad";
  return null;
}

export function getRatioTier(
  metric: RatioKey,
  value: number | null | undefined,
  sector?: string | null,
  storedTier?: string | null
): "good" | "fair" | "bad" | "none" {
  if (value == null || !Number.isFinite(value)) {
    return "none";
  }

  const normalizedStored = normalizeTier(storedTier);
  if (normalizedStored) {
    return normalizedStored;
  }

  const sectorKey = (sector || "DEFAULT").toUpperCase();
  const rules = SECTOR_THRESHOLDS[sectorKey] ?? SECTOR_THRESHOLDS.DEFAULT;
  const [goodEdge, warnEdge, lowerIsBetter] = rules[metric];

  if (lowerIsBetter) {
    if (value <= 0 && (metric === "pe" || metric === "pbv")) return "bad";
    if (value <= goodEdge) return "good";
    if (value <= warnEdge) return "fair";
    return "bad";
  }

  if (value >= goodEdge) return "good";
  if (value >= warnEdge) return "fair";
  return "bad";
}

export function getRatioBoxClass(
  metric: RatioKey,
  value: number | null | undefined,
  sector?: string | null,
  storedTier?: string | null
): string {
  const tier = getRatioTier(metric, value, sector, storedTier);
  if (tier === "good") {
    return "bg-emerald-950/80 text-emerald-300 border border-emerald-700/70";
  }
  if (tier === "fair") {
    return "bg-amber-950/75 text-amber-200 border border-amber-600/70";
  }
  if (tier === "bad") {
    return "bg-rose-950/80 text-rose-300 border border-rose-700/70";
  }
  return "bg-slate-800/60 text-slate-400 border border-slate-700/60";
}