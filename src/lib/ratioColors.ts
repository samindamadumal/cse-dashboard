import { normalizeSector } from "./sectors";

export type RatioKey =
  | "pe"
  | "pbv"
  | "roe_pct"
  | "roa_pct"
  | "debt_to_equity"
  | "current_ratio"
  | "fcf_per_share";

export type RatioTier = "good" | "fair" | "caution";

type MetricBenchmark = {
  goodMax?: number;
  fairMax?: number; // lower-is-better metrics (pe, pbv, debt_to_equity)
  goodMin?: number;
  fairMin?: number; // higher-is-better metrics (roe_pct, roa_pct, current_ratio, fcf_per_share)
};

type SectorBenchmark = Partial<Record<RatioKey, MetricBenchmark>>;

const DEFAULT_BENCHMARK: SectorBenchmark = {
  pe: { goodMax: 10, fairMax: 18 },
  pbv: { goodMax: 1.2, fairMax: 2.2 },
  roe_pct: { goodMin: 15, fairMin: 9 },
  roa_pct: { goodMin: 6, fairMin: 3 },
  debt_to_equity: { goodMax: 0.8, fairMax: 1.8 },
  current_ratio: { goodMin: 1.5, fairMin: 1.0 },
  fcf_per_share: { goodMin: 1, fairMin: 0 },
};

const SECTOR_BENCHMARKS: Record<string, SectorBenchmark> = {
  BANKS: {
    pe: { goodMax: 6, fairMax: 10 },
    pbv: { goodMax: 0.9, fairMax: 1.4 },
    roe_pct: { goodMin: 14, fairMin: 9 },
    roa_pct: { goodMin: 1.5, fairMin: 0.9 },
  },
  "DIVERSIFIED FINANCIALS": {
    pe: { goodMax: 7, fairMax: 12 },
    pbv: { goodMax: 1.0, fairMax: 1.6 },
    roe_pct: { goodMin: 15, fairMin: 9 },
    roa_pct: { goodMin: 2.5, fairMin: 1.2 },
    debt_to_equity: { goodMax: 3.0, fairMax: 6.0 },
  },
  INSURANCE: {
    pe: { goodMax: 8, fairMax: 14 },
    pbv: { goodMax: 1.2, fairMax: 2.0 },
    roe_pct: { goodMin: 14, fairMin: 8 },
    roa_pct: { goodMin: 3.0, fairMin: 1.5 },
  },
  "REAL ESTATE MANAGEMENT & DEVELOPMENT": {
    pe: { goodMax: 10, fairMax: 18 },
    pbv: { goodMax: 0.7, fairMax: 1.2 },
    roe_pct: { goodMin: 10, fairMin: 5 },
    debt_to_equity: { goodMax: 0.7, fairMax: 1.5 },
    current_ratio: { goodMin: 1.3, fairMin: 0.9 },
  },
  ENERGY: {
    pe: { goodMax: 8, fairMax: 14 },
    pbv: { goodMax: 1.1, fairMax: 1.8 },
    roe_pct: { goodMin: 14, fairMin: 8 },
    debt_to_equity: { goodMax: 0.8, fairMax: 1.6 },
    current_ratio: { goodMin: 1.3, fairMin: 0.9 },
  },
  MATERIALS: {
    pe: { goodMax: 8, fairMax: 15 },
    pbv: { goodMax: 1.0, fairMax: 1.8 },
    roe_pct: { goodMin: 14, fairMin: 8 },
    debt_to_equity: { goodMax: 0.8, fairMax: 1.6 },
    current_ratio: { goodMin: 1.5, fairMin: 1.0 },
  },
  MANUFACTURING: {
    pe: { goodMax: 8, fairMax: 14 },
    pbv: { goodMax: 1.1, fairMax: 1.8 },
    roe_pct: { goodMin: 15, fairMin: 9 },
    debt_to_equity: { goodMax: 0.7, fairMax: 1.5 },
    current_ratio: { goodMin: 1.5, fairMin: 1.0 },
  },
  PLANTATION: {
    pe: { goodMax: 6, fairMax: 12 },
    pbv: { goodMax: 0.9, fairMax: 1.5 },
    roe_pct: { goodMin: 16, fairMin: 9 },
    debt_to_equity: { goodMax: 0.6, fairMax: 1.3 },
    current_ratio: { goodMin: 1.2, fairMin: 0.8 },
  },
  "CAPITAL GOODS": {
    pe: { goodMax: 9, fairMax: 16 },
    pbv: { goodMax: 1.0, fairMax: 1.7 },
    roe_pct: { goodMin: 13, fairMin: 7 },
    debt_to_equity: { goodMax: 0.9, fairMax: 1.8 },
    current_ratio: { goodMin: 1.4, fairMin: 1.0 },
  },
  "DIVERSIFIED CONGLOMERATES": {
    pe: { goodMax: 9, fairMax: 15 },
    pbv: { goodMax: 0.9, fairMax: 1.6 },
    roe_pct: { goodMin: 13, fairMin: 7 },
    debt_to_equity: { goodMax: 0.9, fairMax: 1.8 },
    current_ratio: { goodMin: 1.3, fairMin: 0.9 },
  },
  "COMMERCIAL & PROFESSIONAL SERVICES": {
    pe: { goodMax: 11, fairMax: 18 },
    pbv: { goodMax: 1.4, fairMax: 2.5 },
    roe_pct: { goodMin: 16, fairMin: 10 },
    debt_to_equity: { goodMax: 0.7, fairMax: 1.5 },
    current_ratio: { goodMin: 1.4, fairMin: 1.0 },
  },
  TRANSPORTATION: {
    pe: { goodMax: 8, fairMax: 15 },
    pbv: { goodMax: 1.0, fairMax: 1.8 },
    roe_pct: { goodMin: 14, fairMin: 7 },
    debt_to_equity: { goodMax: 1.0, fairMax: 2.0 },
    current_ratio: { goodMin: 1.2, fairMin: 0.8 },
  },
  "AUTOMOBILES & COMPONENTS": {
    pe: { goodMax: 9, fairMax: 16 },
    pbv: { goodMax: 1.2, fairMax: 2.0 },
    roe_pct: { goodMin: 15, fairMin: 8 },
    debt_to_equity: { goodMax: 0.8, fairMax: 1.6 },
    current_ratio: { goodMin: 1.3, fairMin: 0.9 },
  },
  "CONSUMER DURABLES & APPAREL": {
    pe: { goodMax: 9, fairMax: 16 },
    pbv: { goodMax: 1.2, fairMax: 2.2 },
    roe_pct: { goodMin: 15, fairMin: 9 },
    debt_to_equity: { goodMax: 0.8, fairMax: 1.6 },
    current_ratio: { goodMin: 1.4, fairMin: 1.0 },
  },
  "CONSUMER SERVICES": {
    pe: { goodMax: 12, fairMax: 20 },
    pbv: { goodMax: 1.3, fairMax: 2.2 },
    roe_pct: { goodMin: 14, fairMin: 8 },
    debt_to_equity: { goodMax: 0.8, fairMax: 1.6 },
    current_ratio: { goodMin: 1.2, fairMin: 0.8 },
  },
  RETAILING: {
    pe: { goodMax: 11, fairMax: 18 },
    pbv: { goodMax: 1.4, fairMax: 2.4 },
    roe_pct: { goodMin: 15, fairMin: 9 },
    debt_to_equity: { goodMax: 0.8, fairMax: 1.6 },
    current_ratio: { goodMin: 1.3, fairMin: 0.9 },
  },
  "FOOD & STAPLES RETAILING": {
    pe: { goodMax: 12, fairMax: 20 },
    pbv: { goodMax: 1.6, fairMax: 2.8 },
    roe_pct: { goodMin: 16, fairMin: 10 },
    debt_to_equity: { goodMax: 0.8, fairMax: 1.6 },
    current_ratio: { goodMin: 1.2, fairMin: 0.9 },
  },
  "FOOD, BEVERAGE & TOBACCO": {
    pe: { goodMax: 11, fairMax: 18 },
    pbv: { goodMax: 1.5, fairMax: 2.6 },
    roe_pct: { goodMin: 18, fairMin: 11 },
    debt_to_equity: { goodMax: 0.7, fairMax: 1.5 },
    current_ratio: { goodMin: 1.3, fairMin: 0.9 },
  },
  "HOUSEHOLD & PERSONAL PRODUCTS": {
    pe: { goodMax: 13, fairMax: 22 },
    pbv: { goodMax: 2.0, fairMax: 3.5 },
    roe_pct: { goodMin: 20, fairMin: 12 },
    debt_to_equity: { goodMax: 0.6, fairMax: 1.3 },
    current_ratio: { goodMin: 1.4, fairMin: 1.0 },
  },
  "HEALTH CARE EQUIPMENT & SERVICES": {
    pe: { goodMax: 12, fairMax: 20 },
    pbv: { goodMax: 1.5, fairMax: 2.6 },
    roe_pct: { goodMin: 15, fairMin: 9 },
    debt_to_equity: { goodMax: 0.7, fairMax: 1.5 },
    current_ratio: { goodMin: 1.3, fairMin: 0.9 },
  },
  "PHARMACEUTICALS, BIOTECHNOLOGY & LIFE SCIENCES": {
    pe: { goodMax: 14, fairMax: 24 },
    pbv: { goodMax: 2.0, fairMax: 3.5 },
    roe_pct: { goodMin: 16, fairMin: 10 },
    debt_to_equity: { goodMax: 0.6, fairMax: 1.3 },
    current_ratio: { goodMin: 1.5, fairMin: 1.0 },
  },
  "SOFTWARE & SERVICES": {
    pe: { goodMax: 15, fairMax: 26 },
    pbv: { goodMax: 2.5, fairMax: 4.5 },
    roe_pct: { goodMin: 18, fairMin: 11 },
    debt_to_equity: { goodMax: 0.5, fairMax: 1.2 },
    current_ratio: { goodMin: 1.6, fairMin: 1.1 },
  },
  "TELECOMMUNICATION SERVICES": {
    pe: { goodMax: 10, fairMax: 16 },
    pbv: { goodMax: 1.5, fairMax: 2.6 },
    roe_pct: { goodMin: 14, fairMin: 8 },
    debt_to_equity: { goodMax: 1.0, fairMax: 1.8 },
    current_ratio: { goodMin: 1.1, fairMin: 0.8 },
  },
  UTILITIES: {
    pe: { goodMax: 10, fairMax: 16 },
    pbv: { goodMax: 1.2, fairMax: 2.0 },
    roe_pct: { goodMin: 12, fairMin: 7 },
    debt_to_equity: { goodMax: 1.1, fairMax: 2.0 },
    current_ratio: { goodMin: 1.1, fairMin: 0.8 },
  },
};

export function getRatioTier(
  metric: RatioKey,
  value: number | null | undefined,
  sector?: string | null,
  storedTier?: string | null
): RatioTier {
  if (value == null || !Number.isFinite(value)) {
    if (storedTier === "good" || storedTier === "fair" || storedTier === "caution") {
      return storedTier;
    }
    return "caution";
  }

  const normalized = normalizeSector(sector);
  const cfg =
    SECTOR_BENCHMARKS[normalized]?.[metric] ?? DEFAULT_BENCHMARK[metric];

  if (!cfg) return "fair";

  if (metric === "pe" || metric === "pbv" || metric === "debt_to_equity") {
    if (value <= 0 && metric !== "debt_to_equity") return "caution";
    if (cfg.goodMax !== undefined && value <= cfg.goodMax) return "good";
    if (cfg.fairMax !== undefined && value <= cfg.fairMax) return "fair";
    return "caution";
  }

  if (cfg.goodMin !== undefined && value >= cfg.goodMin) return "good";
  if (cfg.fairMin !== undefined && value >= cfg.fairMin) return "fair";
  return "caution";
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
    return "bg-amber-950/70 text-amber-300 border border-amber-700/70";
  }
  return "bg-rose-950/80 text-rose-300 border border-rose-700/70";
}