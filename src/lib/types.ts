export interface Company {
  symbol: string;
  name?: string;
  sector: string;
  updated_at?: string;
}

export interface DailyValuation {
  symbol: string;
  symbol_matched_in_csv?: string;
  as_of_date: string;
  market_price: number | null;
  ttm_eps: number | null;
  nav_per_share: number | null;
  pe: number | null;
  pbv: number | null;
  roe_pct: number | null;
  roa_pct?: number | null;
  dividend_yield_pct?: number | null;
  dividend_payout_pct?: number | null;
  debt_to_equity: number | null;
  current_ratio: number | null;
  fcf_per_share: number | null;
  color_tiers?: Record<string, string>;
}

export interface AnnualSummary5Y {
  symbol: string;
  fiscal_year?: string;
  period_end: string;
  revenue: number | null;
  pat_equity_holders: number | null;
  equity_attributable_to_owners: number | null;
  basic_eps_cumulative: number | null;
  dps_per_share: number | null;
  free_cash_flow?: number | null;
}

export interface FinancialStatement {
  symbol: string;
  period_end: string;
  statement_type?: string;
  revenue: number | null;
  pat_equity_holders: number | null;
  eps: number | null;
  total_liabilities: number | null;
  nav_per_share: number | null;
}