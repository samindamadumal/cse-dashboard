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
  period_months?: number | null;
  report_type?: string | null;
  statement_type?: string | null;
  revenue: number | null;
  pat_equity_holders: number | null;
  basic_eps_cumulative: number | null;
  eps?: number | null;
  dps_per_share?: number | null;
  total_assets?: number | null;
  total_equity?: number | null;
  equity_attributable_to_owners?: number | null;
  total_debt?: number | null;
  total_liabilities?: number | null;
  current_assets?: number | null;
  current_liabilities?: number | null;
  nav_per_share: number | null;
  operating_cash_flow?: number | null;
  capex_total?: number | null;
}