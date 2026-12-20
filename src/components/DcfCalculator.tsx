"use client";

import { useState } from "react";

export default function DcfCalculator({
  fcfPerShare,
  marketPrice,
}: {
  fcfPerShare: number | null;
  marketPrice: number | null;
}) {
  const baseFcf = fcfPerShare ?? 10;
  const [growth, setGrowth] = useState(8);
  const [discount, setDiscount] = useState(14);
  const [terminalMult, setTerminalMult] = useState(8);

  const g = growth / 100;
  const r = discount / 100;

  let pvSum = 0;
  let lastFcf = baseFcf;
  for (let yr = 1; yr <= 5; yr++) {
    lastFcf = lastFcf * (1 + g);
    pvSum += lastFcf / Math.pow(1 + r, yr);
  }
  const terminalVal = (lastFcf * terminalMult) / Math.pow(1 + r, 5);
  const intrinsicValue = pvSum + terminalVal;
  const upside =
    marketPrice && marketPrice > 0
      ? ((intrinsicValue - marketPrice) / marketPrice) * 100
      : null;

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
      <h3 className="text-sm font-semibold text-white mb-4">Interactive 5Y DCF Calculator</h3>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="space-y-4 text-xs text-slate-300">
          <div>
            <div className="flex justify-between mb-1">
              <span>5Y FCF Growth Rate</span>
              <span className="font-bold text-emerald-400">{growth}%</span>
            </div>
            <input
              type="range"
              min={-5}
              max={25}
              value={growth}
              onChange={(e) => setGrowth(Number(e.target.value))}
              className="w-full accent-emerald-500"
            />
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <span>Discount Rate (Required Return)</span>
              <span className="font-bold text-amber-400">{discount}%</span>
            </div>
            <input
              type="range"
              min={8}
              max={24}
              value={discount}
              onChange={(e) => setDiscount(Number(e.target.value))}
              className="w-full accent-amber-500"
            />
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <span>Exit FCF Multiple</span>
              <span className="font-bold text-sky-400">{terminalMult}x</span>
            </div>
            <input
              type="range"
              min={4}
              max={18}
              value={terminalMult}
              onChange={(e) => setTerminalMult(Number(e.target.value))}
              className="w-full accent-sky-500"
            />
          </div>
        </div>

        <div className="flex flex-col justify-center rounded-lg border border-slate-800 bg-slate-950 p-4 text-center">
          <div className="text-xs uppercase tracking-wider text-slate-400">
            Estimated Intrinsic Value
          </div>
          <div className="mt-1 text-3xl font-bold text-white">
            LKR {intrinsicValue.toFixed(2)}
          </div>
          {upside !== null && (
            <div
              className={`mt-2 text-sm font-semibold ${
                upside >= 0 ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              {upside >= 0 ? `+${upside.toFixed(1)}% Margin of Safety` : `${upside.toFixed(1)}% Overvalued`}
            </div>
          )}
          <div className="mt-2 text-[11px] text-slate-500">
            Base FCF/Share: LKR {baseFcf.toFixed(2)} · Current Price: LKR {marketPrice?.toFixed(2) ?? "—"}
          </div>
        </div>
      </div>
    </div>
  );
}