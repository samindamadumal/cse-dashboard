export type Tier = "STRONG" | "FAIR" | "CAUTION";

export interface SectorBenchmark {
  pe: [number, number];          // [max STRONG, max FAIR]
  pbv: [number, number];         // [max STRONG, max FAIR]
  roe_pct: [number, number];     // [min STRONG, min FAIR]
  debt_to_equity: [number, number] | null; // null = skip for banks/financials
  current_ratio: [number, number] | null;  // null = skip for banks/financials
  fcf_per_share: [number, number];         // [min STRONG, min FAIR]
}

const FINANCIALS: SectorBenchmark = {
  pe: [6, 10],
  pbv: [0.8, 1.3],
  roe_pct: [15, 10],
  debt_to_equity: null,
  current_ratio: null,
  fcf_per_share: [0, -5],
};

const CYCLICALS: SectorBenchmark = {
  pe: [8, 14],
  pbv: [1.0, 1.8],
  roe_pct: [15, 10],
  debt_to_equity: [0.5, 1.0],
  current_ratio: [1.5, 1.1],
  fcf_per_share: [1, 0],
};

const CONSUMER: SectorBenchmark = {
  pe: [12, 18],
  pbv: [1.5, 2.5],
  roe_pct: [18, 12],
  debt_to_equity: [0.5, 1.0],
  current_ratio: [1.3, 1.0],
  fcf_per_share: [1, 0],
};

const DEFENSIVE_TECH: SectorBenchmark = {
  pe: [14, 22],
  pbv: [2.0, 3.5],
  roe_pct: [20, 12],
  debt_to_equity: [0.4, 0.8],
  current_ratio: [1.5, 1.0],
  fcf_per_share: [1, 0],
};

const UTILITIES_RE: SectorBenchmark = {
  pe: [10, 16],
  pbv: [0.9, 1.4],
  roe_pct: [12, 8],
  debt_to_equity: [0.8, 1.5],
  current_ratio: [1.2, 1.0],
  fcf_per_share: [0.5, 0],
};

export const SECTOR_BENCHMARKS: Record<string, SectorBenchmark> = {
  // Financials
  "Banks": FINANCIALS,
  "BANKING": FINANCIALS,
  "Diversified Financials": FINANCIALS,
  "Insurance": FINANCIALS,

  // Cyclicals & Commodities
  "Energy": CYCLICALS,
  "ENERGY": CYCLICALS,
  "Materials": CYCLICALS,
  "Capital Goods": CYCLICALS,
  "Transportation": CYCLICALS,
  "Automobiles & Components": CYCLICALS,
  "PLANTATION": CYCLICALS,
  "MANUFACTURING": CYCLICALS,
  "DIVERSIFIED": CYCLICALS,

  // Consumer & Retail
  "Consumer Durables & Apparel": CONSUMER,
  "Consumer Services": CONSUMER,
  "Retailing": CONSUMER,
  "Food & Staples Retailing": CONSUMER,
  "Food, Beverage & Tobacco": CONSUMER,
  "Household & Personal Products": CONSUMER,
  "CONSUMER": CONSUMER,

  // Defensive / Tech / Services
  "Health Care Equipment & Services": DEFENSIVE_TECH,
  "Software & Services": DEFENSIVE_TECH,
  "Commercial & Professional Services": DEFENSIVE_TECH,
  "Telecommunication Services": DEFENSIVE_TECH,
  "TELECOM": DEFENSIVE_TECH,

  // Utilities & Real Estate
  "Utilities": UTILITIES_RE,
  "Real Estate Management&Development": UTILITIES_RE,
  "Real Estate Management & Development": UTILITIES_RE,
};

export function getSectorBenchmark(sector?: string | null): SectorBenchmark {
  if (!sector) return CYCLICALS;
  return SECTOR_BENCHMARKS[sector.trim()] ?? CYCLICALS;
}

export function getRatioTier(
  metric: keyof SectorBenchmark,
  value: number | null | undefined,
  sector?: string | null
): Tier | null {
  if (value == null) return null;
  const rules = getSectorBenchmark(sector)[metric];
  if (!rules) return null;

  const [strong, fair] = rules;
  // Lower-is-better metrics
  if (metric === "pe" || metric === "pbv" || metric === "debt_to_equity") {
    if (value <= 0 && metric !== "debt_to_equity") return "CAUTION";
    if (value <= strong) return "STRONG";
    if (value <= fair) return "FAIR";
    return "CAUTION";
  }

  // Higher-is-better metrics
  if (value >= strong) return "STRONG";
  if (value >= fair) return "FAIR";
  return "CAUTION";
}