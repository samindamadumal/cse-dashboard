"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Company, DailyValuation } from "@/lib/types";
import { getRatioBoxClass, RatioKey } from "@/lib/ratioColors";

type PeerRow = DailyValuation & { sector: string };

type MetricConfig = {
  label: string;
  format: (r: PeerRow) => string;
  ratioKey?: RatioKey;
  getRawValue?: (r: PeerRow) => number | null | undefined;
};

export default function ComparePage() {
  const [rows, setRows] = useState<PeerRow[]>([]);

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
      (companies as Company[] | null)?.forEach((c) => {
        sectorMap.set(c.symbol, c.sector);
      });

      const map = new Map<string, PeerRow>();
      (valuations as DailyValuation[] | null)?.forEach((v) => {
        if (!map.has(v.symbol)) {
          map.set(v.symbol, {
            ...v,
            sector: sectorMap.get(v.symbol) || "DEFAULT",
          });
        }
      });

      setRows(Array.from(map.values()));
    }
    load();
  }, []);

  const metrics: MetricConfig[] = [
    {
      label: "Market Price (LKR)",
      format: (r) => r.market_price?.toFixed(2) ?? "—",
    },
    {
      label: "TTM EPS",
      format: (r) => r.ttm_eps?.toFixed(2) ?? "—",
    },
    {
      label: "NAV / Share",
      format: (r) => r.nav_per_share?.toFixed(2) ?? "—",
    },
    {
      label: "P/E",
      ratioKey: "pe",
      getRawValue: (r) => r.pe,
      format: (r) => r.pe?.toFixed(2) ?? "—",
    },
    {
      label: "P/BV",
      ratioKey: "pbv",
      getRawValue: (r) => r.pbv,
      format: (r) => r.pbv?.toFixed(2) ?? "—",
    },
    {
      label: "ROE %",
      ratioKey: "roe_pct",
      getRawValue: (r) => r.roe_pct,
      format: (r) => (r.roe_pct != null ? `${r.roe_pct.toFixed(1)}%` : "—"),
    },
    {
      label: "Debt / Equity",
      ratioKey: "debt_to_equity",
      getRawValue: (r) => r.debt_to_equity,
      format: (r) => r.debt_to_equity?.toFixed(2) ?? "—",
    },
    {
      label: "Current Ratio",
      ratioKey: "current_ratio",
      getRawValue: (r) => r.current_ratio,
      format: (r) => r.current_ratio?.toFixed(2) ?? "—",
    },
    {
      label: "FCF / Share",
      ratioKey: "fcf_per_share",
      getRawValue: (r) => r.fcf_per_share,
      format: (r) => r.fcf_per_share?.toFixed(2) ?? "—",
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Sector Peer Comparison</h1>
        <p className="text-sm text-slate-400">Side-by-side fundamental ratios across all synced CSE companies.</p>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-800 bg-slate-950/60 text-xs uppercase text-slate-400">
            <tr>
              <th className="px-4 py-3">Metric</th>
              {rows.map((r) => (
                <th key={r.symbol} className="px-4 py-3 text-right text-white">
                  <div>{r.symbol}</div>
                  <div className="text-[10px] font-normal text-slate-400">{r.sector}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {metrics.map((m) => (
              <tr key={m.label} className="hover:bg-slate-800/40">
                <td className="px-4 py-3 font-medium text-slate-300">{m.label}</td>
                {rows.map((r) => {
                  const text = m.format(r);
                  if (!m.ratioKey || !m.getRawValue) {
                    return (
                      <td key={r.symbol} className="px-4 py-3 text-right font-mono text-white">
                        {text}
                      </td>
                    );
                  }

                  const boxClass = getRatioBoxClass(
                    m.ratioKey,
                    m.getRawValue(r),
                    r.sector,
                    r.color_tiers?.[m.ratioKey]
                  );

                  return (
                    <td key={r.symbol} className="px-4 py-3 text-right">
                      <span
                        className={`inline-block rounded-md px-2 py-0.5 font-mono text-xs font-semibold ${boxClass}`}
                      >
                        {text}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}