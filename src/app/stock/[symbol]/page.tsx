"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Company, DailyValuation, AnnualSummary5Y, FinancialStatement } from "@/lib/types";
import { getRatioTier } from "@/lib/sectorBenchmarks";
import { getTierBorder, TierPill } from "@/components/TierBadge";
import ValuationCharts from "@/components/ValuationCharts";
import DcfCalculator from "@/components/DcfCalculator";
import CompanyNotes from "@/components/CompanyNotes";

type BasisKind = "consolidated" | "company" | "unknown";

function normalizeBasisTag(raw: unknown): BasisKind {
  const tag = String(raw ?? "").trim().toUpperCase();
  if (!tag) return "unknown";
  if (tag.includes("CONSOL") || tag.includes("GROUP")) return "consolidated";
  if (tag.includes("COMPANY") || tag.includes("STANDALONE") || tag.includes("BANK")) {
    return "company";
  }
  return "unknown";
}

function hasNumericSeriesData(row: AnnualSummary5Y): boolean {
  const rec = row as unknown as Record<string, unknown>;
  return [rec.revenue, rec.pat, rec.eps, rec.dps, rec.equity].some(
    (v) => typeof v === "number" && Number.isFinite(v)
  );
}

function pickChartSeries(
  rows: AnnualSummary5Y[],
  stmts: FinancialStatement[],
  sector?: string | null
): {
  filteredSeries: AnnualSummary5Y[];
  basis: BasisKind;
  label: string;
  shortLabel: string;
  spanLabel: string;
} {
  const isBank = (sector || "").toUpperCase().includes("BANK");
  const validRows = rows.filter(hasNumericSeriesData);

  const consolidatedRows = validRows.filter((r) => {
    const rec = r as unknown as Record<string, unknown>;
    return (
      normalizeBasisTag(rec.report_basis ?? rec.basis ?? rec.statement_type ?? rec.report_type) ===
      "consolidated"
    );
  });

  const companyRows = validRows.filter((r) => {
    const rec = r as unknown as Record<string, unknown>;
    return (
      normalizeBasisTag(rec.report_basis ?? rec.basis ?? rec.statement_type ?? rec.report_type) ===
      "company"
    );
  });

  // Prefer Consolidated 5Y/10Y history when present; otherwise fall back to Company/Bank history
  let chosenRows: AnnualSummary5Y[] = [];
  let basis: BasisKind = "unknown";

  if (consolidatedRows.length > 0) {
    chosenRows = consolidatedRows;
    basis = "consolidated";
  } else if (companyRows.length > 0) {
    chosenRows = companyRows;
    basis = "company";
  } else if (validRows.length > 0) {
    chosenRows = validRows;
    const stmtTags = stmts
      .map((s) => normalizeBasisTag(s.report_type ?? s.statement_type))
      .filter((t) => t !== "unknown");
    const hasGroupStmt = stmtTags.includes("consolidated");
    const hasCompanyStmt = stmtTags.includes("company");

    if (hasGroupStmt && !hasCompanyStmt) {
      basis = "consolidated";
    } else if (hasCompanyStmt || isBank) {
      basis = "company";
    } else {
      basis = "company";
    }
  }

  if (chosenRows.length === 0) {
    return {
      filteredSeries: [],
      basis: "unknown",
      label: "No 5Y / 10Y Summary Synced",
      shortLabel: "No 5Y/10Y Data",
      spanLabel: "No historical summary",
    };
  }

  // Keep up to the most recent 10 fiscal years (10Y if available, else 5Y/available)
  const ordered = [...chosenRows].sort((a, b) =>
    String(a.period_end).localeCompare(String(b.period_end))
  );
  const windowed = ordered.slice(-10);
  const count = windowed.length;
  const span = count >= 8 ? "10Y" : count >= 4 ? "5Y" : `${count}Y`;

  if (basis === "consolidated") {
    return {
      filteredSeries: windowed,
      basis: "consolidated",
      label: `Consolidated (${span} Summary)`,
      shortLabel: `Consolidated (${span})`,
      spanLabel: `Consolidated ${span}`,
    };
  }

  const entity = isBank ? "Bank" : "Company";
  return {
    filteredSeries: windowed,
    basis: "company",
    label: `${entity} (${span} Summary)`,
    shortLabel: `${entity} (${span})`,
    spanLabel: `${entity} ${span}`,
  };
}

function resolveValuationBasis(
  latest: DailyValuation,
  stmts: FinancialStatement[],
  chartBasis: BasisKind,
  sector?: string | null
): { label: string; isFallback: boolean } {
  const isBank = (sector || "").toUpperCase().includes("BANK");
  const latestRec = latest as unknown as Record<string, unknown>;
  const latestTag = normalizeBasisTag(
    latestRec.report_basis ?? latestRec.basis ?? latestRec.statement_type
  );

  if (latestTag === "consolidated") {
    return { label: "Consolidated Ratios", isFallback: false };
  }
  if (latestTag === "company") {
    return {
      label: isBank ? "Bank Ratios (Standalone)" : "Company Ratios (Standalone)",
      isFallback: true,
    };
  }

  const stmtTags = stmts
    .map((s) => normalizeBasisTag(s.report_type ?? s.statement_type))
    .filter((t) => t !== "unknown");
  if (stmtTags.includes("consolidated")) {
    return { label: "Consolidated Ratios", isFallback: false };
  }
  if (stmtTags.includes("company") || isBank || chartBasis === "company") {
    return {
      label: isBank ? "Bank Ratios (Standalone)" : "Company Ratios (Standalone)",
      isFallback: true,
    };
  }

  return { label: "Consolidated / Latest Ratios", isFallback: false };
}

function StockDetailContent() {
  const params = useParams<{ symbol?: string | string[] }>();
  const rawSymbol = Array.isArray(params?.symbol) ? params.symbol[0] : params?.symbol;
  const symbol = rawSymbol ? decodeURIComponent(String(rawSymbol)) : "";

  const [company, setCompany] = useState<Company | null>(null);
  const [latest, setLatest] = useState<DailyValuation | null>(null);
  const [series, setSeries] = useState<AnnualSummary5Y[]>([]);
  const [stmts, setStmts] = useState<FinancialStatement[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!symbol) {
      setLoading(false);
      return;
    }

    let cancelled = false;

    async function load() {
      setLoading(true);
      const [{ data: comp }, { data: vals }, { data: s5y }, { data: fs }] = await Promise.all([
        supabase
          .from("companies")
          .select("symbol, name, sector")
          .eq("symbol", symbol)
          .maybeSingle(),
        supabase
          .from("daily_valuations")
          .select("*")
          .eq("symbol", symbol)
          .order("as_of_date", { ascending: false })
          .limit(1),
        supabase
          .from("annual_summary_5y")
          .select("*")
          .eq("symbol", symbol)
          .order("period_end", { ascending: true }),
        supabase
          .from("financial_statements")
          .select("*")
          .eq("symbol", symbol)
          .order("period_end", { ascending: false })
          .limit(8),
      ]);

      if (cancelled) return;

      setCompany((comp as Company) || null);
      setLatest((vals?.[0] as DailyValuation) || null);
      setSeries((s5y as AnnualSummary5Y[]) || []);
      setStmts((fs as FinancialStatement[]) || []);
      setLoading(false);
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [symbol]);

  if (loading) return <div className="py-12 text-center text-slate-400">Loading {symbol}...</div>;
  if (!latest) return <div className="py-12 text-center text-rose-400">No valuation data found for {symbol}.</div>;

  const sector = company?.sector;
  const tiers = latest.color_tiers || {};
  const chartInfo = pickChartSeries(series, stmts, sector);
  const valuationBasis = resolveValuationBasis(latest, stmts, chartInfo.basis, sector);

  const cards = [
    ["Market Price", latest.market_price != null ? `LKR ${latest.market_price.toFixed(2)}` : "—", null],
    ["TTM EPS", latest.ttm_eps?.toFixed(2) ?? "—", null],
    ["NAV / Share", latest.nav_per_share?.toFixed(2) ?? "—", null],
    ["P/E Ratio", latest.pe?.toFixed(2) ?? "—", getRatioTier("pe", latest.pe, sector) ?? tiers.pe],
    ["P/BV Ratio", latest.pbv?.toFixed(2) ?? "—", getRatioTier("pbv", latest.pbv, sector) ?? tiers.pbv],
    ["ROE %", latest.roe_pct != null ? `${latest.roe_pct.toFixed(1)}%` : "—", getRatioTier("roe_pct", latest.roe_pct, sector) ?? tiers.roe_pct],
    ["Debt / Equity", latest.debt_to_equity?.toFixed(2) ?? "—", getRatioTier("debt_to_equity", latest.debt_to_equity, sector) ?? tiers.debt_to_equity],
    ["Current Ratio", latest.current_ratio?.toFixed(2) ?? "—", getRatioTier("current_ratio", latest.current_ratio, sector) ?? tiers.current_ratio],
    ["FCF / Share", latest.fcf_per_share?.toFixed(2) ?? "—", getRatioTier("fcf_per_share", latest.fcf_per_share, sector) ?? tiers.fcf_per_share],
  ] as const;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/" className="mb-2 inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Screener
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {company?.name ?? latest.symbol}
            </h1>
            {company?.sector && (
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-0.5 text-xs font-medium text-emerald-300">
                {company.sector}
              </span>
            )}
            <span
              className={`rounded-full border px-3 py-0.5 text-xs font-medium ${
                chartInfo.basis === "consolidated"
                  ? "border-sky-500/30 bg-sky-500/10 text-sky-300"
                  : chartInfo.basis === "company"
                    ? "border-amber-500/30 bg-amber-500/10 text-amber-200"
                    : "border-slate-700 bg-slate-800/80 text-slate-300"
              }`}
            >
              Charts: {chartInfo.shortLabel}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            <span className="font-mono font-semibold text-slate-200">{latest.symbol}</span>
            {" · "}CSV Match: <span className="text-slate-200">{latest.symbol_matched_in_csv ?? latest.symbol}</span>
            {" · "}As of <span className="text-slate-200">{latest.as_of_date}</span>
            {" · "}{valuationBasis.label}
            {" · "}{chartInfo.label}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {cards.map(([label, val, tier]) => (
          <div key={label} className={`rounded-xl border border-slate-800 border-l-4 p-4 ${getTierBorder(tier)}`}>
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] uppercase tracking-wider text-slate-400">{label}</span>
              <TierPill tier={tier} />
            </div>
            <div className="mt-2 text-xl font-bold text-white">{val}</div>
          </div>
        ))}
      </div>

      <div className="space-y-2">
        {chartInfo.filteredSeries.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-6 text-center text-xs text-slate-400">
            No Consolidated or Company 5Y / 10Y summary rows are in <code className="text-slate-200">annual_summary_5y</code> for {latest.symbol} yet.
          </div>
        ) : (
          <>
            {chartInfo.filteredSeries.length === 1 && (
              <div className="text-xs text-amber-300">
                Showing 1 available fiscal year ({chartInfo.spanLabel}). Sync remaining annual report years to plot a full 5Y/10Y trend.
              </div>
            )}
            <ValuationCharts data={chartInfo.filteredSeries} />
          </>
        )}
        <p className="text-[11px] text-slate-400">
          Ratio cards prioritize Consolidated/Group figures when available; historical charts use Consolidated 5Y/10Y summaries first and automatically fall back to Company/Bank 5Y/10Y summaries when Consolidated history is unavailable.
        </p>
      </div>

      <CompanyNotes symbol={symbol} />

      <DcfCalculator fcfPerShare={latest.fcf_per_share} marketPrice={latest.market_price} />

      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900">
        <div className="border-b border-slate-800 px-4 py-3 text-sm font-semibold text-white">
          Financial Statements Breakdown
        </div>
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-950/60 uppercase text-slate-400">
            <tr>
              <th className="px-4 py-2.5">Period End</th>
              <th className="px-4 py-2.5">Type</th>
              <th className="px-4 py-2.5 text-right">Revenue (LKR M)</th>
              <th className="px-4 py-2.5 text-right">PAT (LKR M)</th>
              <th className="px-4 py-2.5 text-right">EPS (Cum.)</th>
              <th className="px-4 py-2.5 text-right">NAV / Sh</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {stmts.map((s, idx) => (
              <tr key={`${s.period_end}-${idx}`} className="hover:bg-slate-800/40">
                <td className="px-4 py-2.5 font-medium text-white">{s.period_end}</td>
                <td className="px-4 py-2.5 text-slate-400">
                  {s.report_type ?? s.statement_type ?? chartInfo.spanLabel}
                  {s.period_months ? ` · ${s.period_months}M` : ""}
                </td>
                <td className="px-4 py-2.5 text-right font-mono">
                  {s.revenue != null ? (s.revenue / 1e6).toFixed(2) : "—"}
                </td>
                <td className="px-4 py-2.5 text-right font-mono">
                  {s.pat_equity_holders != null ? (s.pat_equity_holders / 1e6).toFixed(2) : "—"}
                </td>
                <td className="px-4 py-2.5 text-right font-mono">
                  {s.basic_eps_cumulative != null
                    ? s.basic_eps_cumulative.toFixed(2)
                    : s.eps != null
                      ? s.eps.toFixed(2)
                      : "—"}
                </td>
                <td className="px-4 py-2.5 text-right font-mono">{s.nav_per_share?.toFixed(2) ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function StockDetailPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-slate-400">Loading stock details...</div>}>
      <StockDetailContent />
    </Suspense>
  );
}