"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Plus, RotateCcw, Search, Sparkles, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Company, DailyValuation } from "@/lib/types";
import { getRatioTier } from "@/lib/sectorBenchmarks";

const STORAGE_KEY = "cse_compare_symbols_v1";

type Tier = "STRONG" | "FAIR" | "CAUTION";

type ExtendedValuation = DailyValuation & {
  companyName?: string | null;
  sector?: string | null;
};

function getValuePillClass(tier?: Tier | string | null): string {
  switch (tier) {
    case "STRONG":
      return "border-emerald-500/50 bg-emerald-950/70 text-emerald-300";
    case "FAIR":
      return "border-amber-500/50 bg-amber-950/70 text-amber-300";
    case "CAUTION":
      return "border-rose-500/50 bg-rose-950/70 text-rose-300";
    default:
      return "border-slate-700 bg-slate-900/80 text-slate-300";
  }
}

function getDividendYieldTier(yieldPct?: number | null): Tier | null {
  if (yieldPct == null) return null;
  if (yieldPct >= 6) return "STRONG";
  if (yieldPct >= 3) return "FAIR";
  return "CAUTION";
}

function getPayoutTier(payoutPct?: number | null): Tier | null {
  if (payoutPct == null || payoutPct <= 0) return null;
  if (payoutPct <= 60) return "STRONG";
  if (payoutPct <= 85) return "FAIR";
  return "CAUTION";
}

function ValuePill({
  value,
  tier,
}: {
  value: string;
  tier?: Tier | string | null;
}) {
  return (
    <span
      className={`inline-flex min-w-[64px] items-center justify-center rounded-md border px-2.5 py-1 font-mono text-xs font-semibold ${getValuePillClass(tier)}`}
    >
      {value}
    </span>
  );
}

function matchesLocalAiQuery(row: ExtendedValuation, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;

  const pe = row.pe ?? Infinity;
  const pbv = row.pbv ?? Infinity;
  const roe = row.roe_pct ?? -Infinity;
  const fcf = row.fcf_per_share ?? -Infinity;
  const de = row.debt_to_equity ?? Infinity;
  const cr = row.current_ratio ?? -Infinity;
  const sector = (row.sector || "").toLowerCase();
  const symbol = row.symbol.toLowerCase();
  const name = (row.companyName || "").toLowerCase();

  const clauses = q
    .split(/\band\b|,/)
    .map((c) => c.trim())
    .filter(Boolean);

  return clauses.every((clause) => {
    if (clause.includes("bank") && !sector.includes("bank")) return false;
    if (
      clause.includes("plantation") &&
      !sector.includes("plantation") &&
      !sector.includes("food")
    ) {
      return false;
    }

    const numMatch = clause.match(/(-?\d+(?:\.\d+)?)/);
    const num = numMatch ? Number(numMatch[1]) : null;

    if (clause.includes("p/e") || clause.includes("pe")) {
      if (num == null) return true;
      return /(under|below|less|lower|<|<=)/.test(clause) ? pe <= num : pe >= num;
    }
    if (clause.includes("p/bv") || clause.includes("pbv")) {
      if (num == null) return true;
      return /(under|below|less|lower|<|<=)/.test(clause) ? pbv <= num : pbv >= num;
    }
    if (clause.includes("roe")) {
      if (num == null) return true;
      return /(under|below|less|lower|<|<=)/.test(clause) ? roe <= num : roe >= num;
    }
    if (clause.includes("fcf")) {
      if (num == null) return true;
      return /(under|below|less|lower|<|<=)/.test(clause) ? fcf <= num : fcf >= num;
    }
    if (clause.includes("debt")) {
      if (num == null) return true;
      return /(under|below|less|lower|<|<=)/.test(clause) ? de <= num : de >= num;
    }
    if (clause.includes("current")) {
      if (num == null) return true;
      return /(under|below|less|lower|<|<=)/.test(clause) ? cr <= num : cr >= num;
    }

    return symbol.includes(clause) || name.includes(clause) || sector.includes(clause);
  });
}

export default function ComparePeersPage() {
  const [allRows, setAllRows] = useState<ExtendedValuation[]>([]);
  const [selectedSymbols, setSelectedSymbols] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [loading, setLoading] = useState(true);

  const [pickerSymbol, setPickerSymbol] = useState("");
  const [aiQuery, setAiQuery] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiMatchedSymbols, setAiMatchedSymbols] = useState<string[] | null>(null);
  const [aiNote, setAiNote] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setSelectedSymbols(parsed.map((s) => String(s).toUpperCase()));
        }
      }
    } catch {
      // Ignore storage errors
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(selectedSymbols));
    } catch {
      // Ignore storage errors
    }
  }, [selectedSymbols, hydrated]);

  useEffect(() => {
    let cancelled = false;

    async function loadScreenerData() {
      setLoading(true);
      const [{ data: vals }, { data: comps }] = await Promise.all([
        supabase
          .from("daily_valuations")
          .select("*")
          .order("as_of_date", { ascending: false }),
        supabase.from("companies").select("symbol, name, sector"),
      ]);

      if (cancelled) return;

      const compMap = new Map<string, { name?: string | null; sector?: string | null }>();
      for (const c of (comps as Company[]) || []) {
        compMap.set(c.symbol.toUpperCase(), { name: c.name, sector: c.sector });
      }

      const latestBySymbol = new Map<string, ExtendedValuation>();
      for (const row of (vals as ExtendedValuation[]) || []) {
        const key = row.symbol.toUpperCase();
        if (!latestBySymbol.has(key)) {
          const meta = compMap.get(key);
          latestBySymbol.set(key, {
            ...row,
            companyName: meta?.name ?? null,
            sector: meta?.sector ?? row.sector ?? null,
          });
        }
      }

      const merged = Array.from(latestBySymbol.values()).sort((a, b) =>
        a.symbol.localeCompare(b.symbol)
      );
      setAllRows(merged);

      setSelectedSymbols((prev) => {
        if (prev.length > 0) return prev;
        const savedRaw = window.localStorage.getItem(STORAGE_KEY);
        if (savedRaw !== null) return prev;
        return merged.map((r) => r.symbol);
      });

      setLoading(false);
    }

    loadScreenerData();
    return () => {
      cancelled = true;
    };
  }, []);

  const rowBySymbol = useMemo(() => {
    const map = new Map<string, ExtendedValuation>();
    for (const r of allRows) map.set(r.symbol.toUpperCase(), r);
    return map;
  }, [allRows]);

  const availableToAdd = useMemo(
    () => allRows.filter((r) => !selectedSymbols.includes(r.symbol.toUpperCase())),
    [allRows, selectedSymbols]
  );

  const comparedRows = useMemo(() => {
    const base = selectedSymbols
      .map((sym) => rowBySymbol.get(sym.toUpperCase()))
      .filter((r): r is ExtendedValuation => Boolean(r));

    if (!aiQuery.trim()) return base;
    if (aiMatchedSymbols) {
      const allowed = new Set(aiMatchedSymbols.map((s) => s.toUpperCase()));
      return base.filter((r) => allowed.has(r.symbol.toUpperCase()));
    }
    return base.filter((r) => matchesLocalAiQuery(r, aiQuery));
  }, [selectedSymbols, rowBySymbol, aiQuery, aiMatchedSymbols]);

  function handleAddToCompare() {
    const clean = pickerSymbol.trim().toUpperCase();
    if (!clean) return;
    setSelectedSymbols((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    setPickerSymbol("");
    setAiMatchedSymbols(null);
    setAiNote(null);
  }

  function handleRemoveFromCompare(symbol: string) {
    const clean = symbol.toUpperCase();
    setSelectedSymbols((prev) => prev.filter((s) => s !== clean));
    setAiMatchedSymbols((prev) => (prev ? prev.filter((s) => s !== clean) : null));
  }

  function handleResetToScreener() {
    setSelectedSymbols(allRows.map((r) => r.symbol.toUpperCase()));
    setAiQuery("");
    setAiMatchedSymbols(null);
    setAiNote(null);
  }

  async function handleAiFilter(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = aiQuery.trim();
    if (!trimmed) {
      setAiMatchedSymbols(null);
      setAiNote(null);
      return;
    }

    const candidates = selectedSymbols
      .map((sym) => rowBySymbol.get(sym.toUpperCase()))
      .filter((r): r is ExtendedValuation => Boolean(r));

    setAiLoading(true);
    setAiNote(null);

    try {
      const res = await fetch("/api/ai-filter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: trimmed, stocks: candidates }),
      });

      if (res.ok) {
        const data = await res.json();
        const symbols: string[] | undefined =
          data?.matchedSymbols ??
          data?.symbols ??
          (Array.isArray(data?.rows)
            ? data.rows.map((x: { symbol: string }) => x.symbol)
            : undefined);

        if (Array.isArray(symbols)) {
          setAiMatchedSymbols(symbols.map((s) => String(s).toUpperCase()));
          setAiNote(`Filtered within ${candidates.length} compared peers.`);
          return;
        }
      }
    } catch {
      // Fallback below
    } finally {
      setAiLoading(false);
    }

    const localMatches = candidates
      .filter((r) => matchesLocalAiQuery(r, trimmed))
      .map((r) => r.symbol.toUpperCase());
    setAiMatchedSymbols(localMatches);
    setAiNote("Applied local AI filter within your compared peers.");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Compare Peers
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Removing a company here only removes it from comparison — your main Screener and Supabase data stay intact.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={pickerSymbol}
            onChange={(e) => setPickerSymbol(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-emerald-500"
          >
            <option value="">Select company from Screener...</option>
            {availableToAdd.map((r) => (
              <option key={r.symbol} value={r.symbol}>
                {r.symbol} {r.companyName ? `— ${r.companyName}` : ""}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleAddToCompare}
            disabled={!pickerSymbol}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-40"
          >
            <Plus className="h-4 w-4" /> Add to Compare
          </button>
          <button
            type="button"
            onClick={handleResetToScreener}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Load All Screener
          </button>
        </div>
      </div>

      <form
        onSubmit={handleAiFilter}
        className="flex flex-col gap-2 rounded-xl border border-slate-800 bg-slate-900/80 p-3 sm:flex-row sm:items-center"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={aiQuery}
            onChange={(e) => {
              setAiQuery(e.target.value);
              if (!e.target.value.trim()) {
                setAiMatchedSymbols(null);
                setAiNote(null);
              }
            }}
            placeholder='AI filter peers: e.g. "ROE greater than 15%" or "P/E under 10 and banks"'
            className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-500"
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            type="submit"
            disabled={aiLoading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {aiLoading ? "Filtering..." : "AI Filter"}
          </button>
          {aiQuery && (
            <button
              type="button"
              onClick={() => {
                setAiQuery("");
                setAiMatchedSymbols(null);
                setAiNote(null);
              }}
              className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800"
            >
              Clear
            </button>
          )}
        </div>
      </form>

      {aiNote && (
        <div className="text-xs text-emerald-300">
          {aiNote} Showing {comparedRows.length} of {selectedSymbols.length} selected peers.
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-slate-400">Loading peer valuations...</div>
      ) : comparedRows.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center">
          <p className="text-sm text-slate-300">No companies match the current comparison view.</p>
          <p className="mt-1 text-xs text-slate-400">
            Use <strong>Add to Compare</strong> above to bring companies in from the main Screener, or clear the AI filter.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/70 uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">Symbol</th>
                <th className="px-4 py-3">Sector</th>
                <th className="px-4 py-3 text-right">Price</th>
                <th className="px-4 py-3 text-right">TTM EPS</th>
                <th className="px-4 py-3 text-right">NAV / Sh</th>
                <th className="px-4 py-3 text-right">Earn. Yield</th>
                <th className="px-4 py-3 text-center">P/E</th>
                <th className="px-4 py-3 text-center">P/BV</th>
                <th className="px-4 py-3 text-center">ROE %</th>
                <th className="px-4 py-3 text-center">Debt / Eq</th>
                <th className="px-4 py-3 text-center">Curr. Ratio</th>
                <th className="px-4 py-3 text-center">FCF / Sh</th>
                <th className="px-4 py-3 text-center">Div. Yield</th>
                <th className="px-4 py-3 text-center">Payout %</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {comparedRows.map((row) => {
                const sector = row.sector;
                const earningsYield =
                  row.ttm_eps != null && row.market_price && row.market_price > 0
                    ? `${((row.ttm_eps / row.market_price) * 100).toFixed(1)}%`
                    : "—";

                const peTier = getRatioTier("pe", row.pe, sector) ?? row.color_tiers?.pe;
                const pbvTier = getRatioTier("pbv", row.pbv, sector) ?? row.color_tiers?.pbv;
                const roeTier =
                  getRatioTier("roe_pct", row.roe_pct, sector) ?? row.color_tiers?.roe_pct;
                const deTier =
                  getRatioTier("debt_to_equity", row.debt_to_equity, sector) ??
                  row.color_tiers?.debt_to_equity;
                const crTier =
                  getRatioTier("current_ratio", row.current_ratio, sector) ??
                  row.color_tiers?.current_ratio;
                const fcfTier =
                  getRatioTier("fcf_per_share", row.fcf_per_share, sector) ??
                  row.color_tiers?.fcf_per_share;

                return (
                  <tr key={row.symbol} className="hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <Link
                        href={`/stock/${encodeURIComponent(row.symbol)}`}
                        className="font-semibold text-white hover:text-emerald-400"
                      >
                        {row.symbol}
                      </Link>
                      {row.companyName && (
                        <div className="max-w-[190px] truncate text-[11px] text-slate-400">
                          {row.companyName}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-300">{sector ?? "—"}</td>
                    <td className="px-4 py-3 text-right font-mono text-white">
                      {row.market_price != null ? row.market_price.toFixed(2) : "—"}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-200">
                      {row.ttm_eps != null ? row.ttm_eps.toFixed(2) : "—"}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-200">
                      {row.nav_per_share != null ? row.nav_per_share.toFixed(2) : "—"}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-200">
                      {earningsYield}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <ValuePill
                        value={row.pe != null ? row.pe.toFixed(2) : "—"}
                        tier={peTier}
                      />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <ValuePill
                        value={row.pbv != null ? row.pbv.toFixed(2) : "—"}
                        tier={pbvTier}
                      />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <ValuePill
                        value={row.roe_pct != null ? `${row.roe_pct.toFixed(1)}%` : "—"}
                        tier={roeTier}
                      />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <ValuePill
                        value={
                          row.debt_to_equity != null ? row.debt_to_equity.toFixed(2) : "—"
                        }
                        tier={deTier}
                      />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <ValuePill
                        value={row.current_ratio != null ? row.current_ratio.toFixed(2) : "—"}
                        tier={crTier}
                      />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <ValuePill
                        value={
                          row.fcf_per_share != null ? row.fcf_per_share.toFixed(2) : "—"
                        }
                        tier={fcfTier}
                      />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <ValuePill
                        value={
                          row.dividend_yield_pct != null
                            ? `${row.dividend_yield_pct.toFixed(1)}%`
                            : "—"
                        }
                        tier={getDividendYieldTier(row.dividend_yield_pct)}
                      />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <ValuePill
                        value={
                          row.dividend_payout_pct != null
                            ? `${row.dividend_payout_pct.toFixed(1)}%`
                            : "—"
                        }
                        tier={getPayoutTier(row.dividend_payout_pct)}
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleRemoveFromCompare(row.symbol)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
                        title="Remove from comparison only"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}