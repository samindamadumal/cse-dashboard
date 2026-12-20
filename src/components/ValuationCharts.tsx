"use client";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import { AnnualSummary5Y } from "@/lib/types";

type ChartRow = {
  year: string;
  revenueM: number;
  patM: number;
  equityM: number;
  eps: number;
  dps: number;
};

type TooltipPayloadItem = {
  name?: string;
  value?: number | string | null;
  color?: string;
  payload?: ChartRow;
};

function formatRatioPct(numerator: number, denominator: number): string {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return "—";
  }
  return `${((numerator / denominator) * 100).toFixed(1)}%`;
}

function RevPatTooltip({
  active,
  label,
  payload,
}: {
  active?: boolean;
  label?: string | number;
  payload?: TooltipPayloadItem[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  const netProfitMargin = row ? formatRatioPct(row.patM, row.revenueM) : "—";

  return (
    <div className="rounded-lg border border-slate-700 bg-slate-950/95 px-3 py-2 text-xs shadow-lg">
      <div className="mb-1.5 font-semibold text-white">{label}</div>
      {payload.map((entry, idx) => (
        <div
          key={`${entry.name ?? "item"}-${idx}`}
          className="flex items-center justify-between gap-4 py-0.5"
          style={{ color: entry.color || "#e2e8f0" }}
        >
          <span>{entry.name} :</span>
          <span className="font-mono">{entry.value ?? "—"}</span>
        </div>
      ))}
      <div className="mt-1.5 flex items-center justify-between gap-4 border-t border-slate-800 pt-1.5 text-emerald-300">
        <span>Net Profit Margin :</span>
        <span className="font-mono">{netProfitMargin}</span>
      </div>
    </div>
  );
}

function EpsDpsTooltip({
  active,
  label,
  payload,
}: {
  active?: boolean;
  label?: string | number;
  payload?: TooltipPayloadItem[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  const dividendPayoutRatio = row ? formatRatioPct(row.dps, row.eps) : "—";

  return (
    <div className="rounded-lg border border-slate-700 bg-slate-950/95 px-3 py-2 text-xs shadow-lg">
      <div className="mb-1.5 font-semibold text-white">{label}</div>
      {payload.map((entry, idx) => (
        <div
          key={`${entry.name ?? "item"}-${idx}`}
          className="flex items-center justify-between gap-4 py-0.5"
          style={{ color: entry.color || "#e2e8f0" }}
        >
          <span>{entry.name} :</span>
          <span className="font-mono">{entry.value ?? "—"}</span>
        </div>
      ))}
      <div className="mt-1.5 flex items-center justify-between gap-4 border-t border-slate-800 pt-1.5 text-amber-300">
        <span>Dividend Payout Ratio :</span>
        <span className="font-mono">{dividendPayoutRatio}</span>
      </div>
    </div>
  );
}

export default function ValuationCharts({ data }: { data: AnnualSummary5Y[] }) {
  const chartData: ChartRow[] = data.map((r) => ({
    year: r.fiscal_year || r.period_end.slice(0, 4),
    revenueM: r.revenue != null ? Number((r.revenue / 1e6).toFixed(2)) : 0,
    patM: r.pat_equity_holders != null ? Number((r.pat_equity_holders / 1e6).toFixed(2)) : 0,
    equityM:
      r.equity_attributable_to_owners != null
        ? Number((r.equity_attributable_to_owners / 1e6).toFixed(2))
        : 0,
    eps: r.basic_eps_cumulative ?? 0,
    dps: r.dps_per_share ?? 0,
  }));

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
        <h3 className="mb-3 text-sm font-semibold text-slate-200">5Y Revenue & PAT (LKR M)</h3>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="year" stroke="#94a3b8" fontSize={12} />
              <YAxis stroke="#94a3b8" fontSize={12} />
              <Tooltip content={<RevPatTooltip />} cursor={{ fill: "rgba(148, 163, 184, 0.2)" }} />
              <Legend />
              <Bar dataKey="revenueM" name="Revenue" fill="#38bdf8" radius={[4, 4, 0, 0]} />
              <Bar dataKey="patM" name="PAT" fill="#10b981" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
        <h3 className="mb-3 text-sm font-semibold text-slate-200">5Y Equity Owners (LKR M)</h3>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="year" stroke="#94a3b8" fontSize={12} />
              <YAxis stroke="#94a3b8" fontSize={12} />
              <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155" }} />
              <Bar dataKey="equityM" name="Equity" fill="#a78bfa" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
        <h3 className="mb-3 text-sm font-semibold text-slate-200">5Y EPS vs DPS (LKR)</h3>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="year" stroke="#94a3b8" fontSize={12} />
              <YAxis stroke="#94a3b8" fontSize={12} />
              <Tooltip content={<EpsDpsTooltip />} cursor={{ fill: "rgba(148, 163, 184, 0.2)" }} />
              <Legend />
              <Bar dataKey="eps" name="EPS" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              <Bar dataKey="dps" name="DPS" fill="#f43f5e" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}