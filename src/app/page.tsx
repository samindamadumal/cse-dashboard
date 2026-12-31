"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { DailyValuation, Company } from "@/lib/types";
import { getRatioBoxClass, getRatioTier, RatioKey } from "@/lib/ratioColors";
import { normalizeSector } from "@/lib/sectors";

type Row = DailyValuation & { sector: string };

type FilterField =
  | "pe"
  | "pbv"
  | "roe_pct"
  | "roa_pct"
  | "debt_to_equity"
  | "current_ratio"
  | "fcf_per_share"
  | "market_price"
  | "ttm_eps";

type FilterOp = "gt" | "gte" | "lt" | "lte" | "eq";
type ShareClass = "ALL" | "N0000" | "X0000";

type AiRule = {
  field: FilterField;
  op: FilterOp;
  value: number;
  label?: string;
};

type AiFilterSpec = {
  sector?: string | null;
  sectors: string[];
  shareClass: ShareClass;
  rules: AiRule[];
  sortBy: FilterField | null;
  sortDir: "asc" | "desc";
  summary: string;
};

const AI_PRESETS = [
  "Banks with P/E under 5 and ROE above 14%",
  "Non-voting X0000 shares below book value",
  "Strong ROE above 15% with positive FCF",
];

const FIELD_LABELS: Record<FilterField, string> = {
  pe: "P/E",
  pbv: "P/BV",
  roe_pct: "ROE %",
  roa_pct: "ROA %",
  debt_to_equity: "D/E",
  current_ratio: "Current Ratio",
  fcf_per_share: "FCF/SH",
  market_price: "Price",
  ttm_eps: "TTM EPS",
};

const OP_SYMBOLS: Record<FilterOp, string> = {
  gt: ">",
  gte: "≥",
  lt: "<",
  lte: "≤",
  eq: "=",
};

function formatRuleLabel(rule: AiRule): string {
  if (rule.label && rule.label.trim()) return rule.label;
  const suffix = rule.field === "roe_pct" || rule.field === "roa_pct" ? "%" : "";
  return `${FIELD_LABELS[rule.field]} ${OP_SYMBOLS[rule.op]} ${rule.value}${suffix}`;
}

function RatioBox({
  metric,
  value,
  sector,
  storedTier,
  text,
}: {
  metric: RatioKey;
  value: number | null | undefined;
  sector?: string | null;
  storedTier?: string | null;
  text: string;
}) {
  const boxClass = getRatioBoxClass(metric, value, sector, storedTier);
  return (
    <span
      className={`inline-block rounded-md px-2 py-0.5 font-mono text-xs font-semibold ${boxClass}`}
    >
      {text}
    </span>
  );
}

function matchesRule(row: Row, rule: AiRule): boolean {
  const raw = row[rule.field];
  if (typeof raw !== "number" || !Number.isFinite(raw)) return false;
  switch (rule.op) {
    case "gt":
      return raw > rule.value;
    case "gte":
      return raw >= rule.value;
    case "lt":
      return raw < rule.value;
    case "lte":
      return raw <= rule.value;
    case "eq":
      return raw === rule.value;
    default:
      return true;
  }
}

export default function ScreenerPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [sectorFilter, setSectorFilter] = useState("ALL");
  const [onlyGreenPe, setOnlyGreenPe] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiFilter, setAiFilter] = useState<AiFilterSpec | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [deletingSymbol, setDeletingSymbol] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const [{ data: companies }, { data: valuations }] = await Promise.all([
        supabase.from("companies").select("*"),
        supabase
          .from("daily_valuations")
          .select("*")
          .order("as_of_date", { ascending: false }),
      ]);

      const sectorMap = new Map<string, string>();
      (companies as Company[] | null)?.forEach((c) =>
        sectorMap.set(c.symbol, normalizeSector(c.sector))
      );

      const latestMap = new Map<string, Row>();
      (valuations as DailyValuation[] | null)?.forEach((v) => {
        if (!latestMap.has(v.symbol)) {
          latestMap.set(v.symbol, {
            ...v,
            sector: normalizeSector(sectorMap.get(v.symbol) || "UNCLASSIFIED"),
          });
        }
      });

      setRows(Array.from(latestMap.values()));
      setLoading(false);
    }
    load();
  }, []);

  async function runAiFilterQuery(promptText: string) {
    const trimmed = promptText.trim();
    if (!trimmed) return;

    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch("/api/ai-filter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error || "AI filter failed.");
        return;
      }

      const sectors: string[] = Array.isArray(data.sectors)
        ? data.sectors.map((s: unknown) => normalizeSector(String(s)))
        : data.sector
        ? [normalizeSector(String(data.sector))]
        : [];

      const shareClass: ShareClass =
        data.shareClass === "N0000" || data.shareClass === "X0000"
          ? data.shareClass
          : "ALL";

      setAiFilter({
        sector: sectors[0] ?? null,
        sectors,
        shareClass,
        rules: Array.isArray(data.rules) ? data.rules : [],
        sortBy: data.sortBy ?? null,
        sortDir: data.sortDir === "desc" ? "desc" : "asc",
        summary: data.summary || trimmed,
      });
    } catch {
      setAiError("Network error while running AI filter.");
    } finally {
      setAiLoading(false);
    }
  }

  async function handleApplyAiFilter(e: React.FormEvent) {
    e.preventDefault();
    await runAiFilterQuery(aiPrompt);
  }

  function removeSectorChip(target: string) {
    if (!aiFilter) return;
    const next = aiFilter.sectors.filter((s) => s !== target);
    setAiFilter({
      ...aiFilter,
      sectors: next,
      sector: next[0] ?? null,
    });
  }

  function removeRuleChip(index: number) {
    if (!aiFilter) return;
    setAiFilter({
      ...aiFilter,
      rules: aiFilter.rules.filter((_, i) => i !== index),
    });
  }

  async function handleDelete(symbol: string) {
    const ok = window.confirm(
      `Remove ${symbol} from Supabase (companies, valuations, 5Y summary, statements)?`
    );
    if (!ok) return;

    setDeletingSymbol(symbol);
    try {
      const res = await fetch(`/api/companies/${encodeURIComponent(symbol)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.error || "Failed to delete company.");
        return;
      }
      setRows((prev) => prev.filter((r) => r.symbol !== symbol));
    } finally {
      setDeletingSymbol(null);
    }
  }

  const sectors = ["ALL", ...Array.from(new Set(rows.map((r) => r.sector)))];
  const query = searchQuery.trim().toLowerCase();

  const filtered = useMemo(() => {
    const list = rows.filter((r) => {
      if (sectorFilter !== "ALL" && r.sector !== sectorFilter) return false;
      if (onlyGreenPe) {
        const peTier = getRatioTier("pe", r.pe, r.sector, r.color_tiers?.pe);
        if (peTier !== "good") return false;
      }
      if (query) {
        const matchesSymbol = r.symbol.toLowerCase().includes(query);
        const matchesSector = r.sector.toLowerCase().includes(query);
        if (!matchesSymbol && !matchesSector) return false;
      }
      if (aiFilter) {
        if (aiFilter.sectors.length > 0) {
          const rowSector = normalizeSector(r.sector);
          const matchedSector = aiFilter.sectors.some(
            (s) => rowSector === s || rowSector.includes(s)
          );
          if (!matchedSector) return false;
        }
        if (
          aiFilter.shareClass === "N0000" &&
          !r.symbol.toUpperCase().endsWith(".N0000")
        ) {
          return false;
        }
        if (
          aiFilter.shareClass === "X0000" &&
          !r.symbol.toUpperCase().endsWith(".X0000")
        ) {
          return false;
        }
        for (const rule of aiFilter.rules) {
          if (!matchesRule(r, rule)) return false;
        }
      }
      return true;
    });

    if (aiFilter?.sortBy) {
      const key = aiFilter.sortBy;
      const dir = aiFilter.sortDir === "desc" ? -1 : 1;
      return [...list].sort((a, b) => {
        const av =
          typeof a[key] === "number" && Number.isFinite(a[key] as number)
            ? (a[key] as number)
            : dir === 1
            ? Infinity
            : -Infinity;
        const bv =
          typeof b[key] === "number" && Number.isFinite(b[key] as number)
            ? (b[key] as number)
            : dir === 1
            ? Infinity
            : -Infinity;
        return (av - bv) * dir;
      });
    }

    return list;
  }, [rows, sectorFilter, onlyGreenPe, query, aiFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">
            CSE Value & Dividend Screener
          </h1>
          <p className="text-sm text-slate-400">
            Live daily valuations synced from Supabase (`rusddijuytjjbaziexdj`)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search symbol or sector..."
            className="w-56 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white placeholder:text-slate-500"
          />

          <select
            value={sectorFilter}
            onChange={(e) => setSectorFilter(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
          >
            {sectors.map((s) => (
              <option key={s} value={s}>
                {s === "ALL" ? "All Sectors" : s}
              </option>
            ))}
          </select>

          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-200">
            <input
              type="checkbox"
              checked={onlyGreenPe}
              onChange={(e) => setOnlyGreenPe(e.target.checked)}
              className="accent-emerald-500"
            />
            Strong P/E Only
          </label>
        </div>
      </div>

      <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/80 p-3">
        <form
          onSubmit={handleApplyAiFilter}
          className="flex flex-col gap-2 sm:flex-row sm:items-center"
        >
          <input
            type="text"
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            placeholder='AI filter: e.g. "ROE greater than 15%" or "Banks with P/E under 5 and .X0000"'
            className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-500"
          />
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={aiLoading}
              className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
            >
              {aiLoading ? "Filtering..." : "AI Filter"}
            </button>
            {aiFilter && (
              <button
                type="button"
                onClick={() => {
                  setAiFilter(null);
                  setAiError(null);
                  setAiPrompt("");
                }}
                className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800"
              >
                Clear
              </button>
            )}
          </div>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-slate-400">Presets:</span>
          {AI_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              disabled={aiLoading}
              onClick={() => {
                setAiPrompt(preset);
                runAiFilterQuery(preset);
              }}
              className="rounded-full border border-slate-700/80 bg-slate-950 px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-emerald-600 hover:text-emerald-300 disabled:opacity-50"
            >
              {preset}
            </button>
          ))}
        </div>
      </div>

      {aiError && (
        <div className="rounded-lg border border-rose-800/70 bg-rose-950/40 px-3 py-2 text-xs text-rose-300">
          {aiError}
        </div>
      )}

      {aiFilter && (
        <div className="space-y-2 rounded-lg border border-emerald-800/60 bg-emerald-950/30 px-3 py-2.5 text-xs text-emerald-200">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>Active AI filter: {aiFilter.summary}</span>
            <span className="text-slate-400">{filtered.length} match(es)</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {aiFilter.sectors.map((sec) => (
              <span
                key={sec}
                className="inline-flex items-center gap-1.5 rounded-full bg-sky-900/60 px-2.5 py-0.5 text-[11px] text-sky-200"
              >
                Sector: {sec}
                <button
                  type="button"
                  onClick={() => removeSectorChip(sec)}
                  className="font-bold hover:text-white"
                  aria-label={`Remove sector ${sec}`}
                >
                  ×
                </button>
              </span>
            ))}

            {aiFilter.shareClass !== "ALL" && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-900/60 px-2.5 py-0.5 text-[11px] text-purple-200">
                Share: .{aiFilter.shareClass}
                <button
                  type="button"
                  onClick={() =>
                    setAiFilter({ ...aiFilter, shareClass: "ALL" })
                  }
                  className="font-bold hover:text-white"
                  aria-label="Remove share class filter"
                >
                  ×
                </button>
              </span>
            )}

            {aiFilter.rules.map((rule, idx) => (
              <span
                key={`${rule.field}-${rule.op}-${rule.value}-${idx}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-900/70 px-2.5 py-0.5 text-[11px] text-emerald-100"
              >
                {formatRuleLabel(rule)}
                <button
                  type="button"
                  onClick={() => removeRuleChip(idx)}
                  className="font-bold hover:text-white"
                  aria-label={`Remove rule ${formatRuleLabel(rule)}`}
                >
                  ×
                </button>
              </span>
            ))}

            {aiFilter.sortBy && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] text-slate-200">
                Sort: {FIELD_LABELS[aiFilter.sortBy]}{" "}
                {aiFilter.sortDir === "desc" ? "↓" : "↑"}
                <button
                  type="button"
                  onClick={() => setAiFilter({ ...aiFilter, sortBy: null })}
                  className="font-bold hover:text-white"
                  aria-label="Remove sort"
                >
                  ×
                </button>
              </span>
            )}
          </div>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-800 bg-slate-950/60 text-xs uppercase text-slate-400">
            <tr>
              <th className="px-4 py-3">Symbol</th>
              <th className="px-4 py-3">Sector</th>
              <th className="px-4 py-3 text-right">Price (LKR)</th>
              <th className="px-4 py-3 text-right">TTM EPS</th>
              <th className="px-4 py-3 text-right">P/E</th>
              <th className="px-4 py-3 text-right">P/BV</th>
              <th className="px-4 py-3 text-right">ROE %</th>
              <th className="px-4 py-3 text-right">FCF/Sh</th>
              <th className="px-4 py-3 text-right">As Of</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {loading ? (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-center text-slate-400">
                  Loading Supabase valuations...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-center text-slate-400">
                  No matching stocks found. Click &quot;Add Company&quot; to sync one.
                </td>
              </tr>
            ) : (
              filtered.map((r) => (
                <tr key={r.symbol} className="transition hover:bg-slate-800/40">
                  <td className="px-4 py-3 font-semibold text-white">
                    <Link
                      href={`/stock/${encodeURIComponent(r.symbol)}`}
                      className="hover:text-emerald-400"
                    >
                      {r.symbol}
                    </Link>
                    {r.symbol_matched_in_csv?.includes(".X0000") && (
                      <span className="ml-2 rounded bg-sky-900/60 px-1.5 py-0.5 text-[10px] text-sky-300">
                        .X Price
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-300">{r.sector}</td>
                  <td className="px-4 py-3 text-right font-mono">
                    {r.market_price?.toFixed(2) ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-right font-mono">
                    {r.ttm_eps?.toFixed(2) ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <RatioBox
                      metric="pe"
                      value={r.pe}
                      sector={r.sector}
                      storedTier={r.color_tiers?.pe}
                      text={r.pe != null ? r.pe.toFixed(2) : "—"}
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <RatioBox
                      metric="pbv"
                      value={r.pbv}
                      sector={r.sector}
                      storedTier={r.color_tiers?.pbv}
                      text={r.pbv != null ? r.pbv.toFixed(2) : "—"}
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <RatioBox
                      metric="roe_pct"
                      value={r.roe_pct}
                      sector={r.sector}
                      storedTier={r.color_tiers?.roe_pct}
                      text={r.roe_pct != null ? `${r.roe_pct.toFixed(1)}%` : "—"}
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <RatioBox
                      metric="fcf_per_share"
                      value={r.fcf_per_share}
                      sector={r.sector}
                      storedTier={r.color_tiers?.fcf_per_share}
                      text={
                        r.fcf_per_share != null
                          ? r.fcf_per_share.toFixed(2)
                          : "—"
                      }
                    />
                  </td>
                  <td className="px-4 py-3 text-right text-xs text-slate-400">
                    {r.as_of_date}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      disabled={deletingSymbol === r.symbol}
                      onClick={() => handleDelete(r.symbol)}
                      className="rounded-md border border-rose-800/70 bg-rose-950/40 px-2.5 py-1 text-xs font-medium text-rose-300 transition hover:bg-rose-900/60 disabled:opacity-50"
                    >
                      {deletingSymbol === r.symbol ? "Removing..." : "Remove"}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}