"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ExternalLink, Loader2, Plus, X } from "lucide-react";
import { supabase } from "@/lib/supabase";

const SECTOR_OPTIONS = [
  "BANKS",
  "DIVERSIFIED FINANCIALS",
  "PLANTATION",
  "FOOD, BEVERAGE & TOBACCO",
  "MANUFACTURING",
  "CONSUMER DURABLES & APPAREL",
  "RETAIL",
  "CAPITAL GOODS",
  "DIVERSIFIED CONGLOMERATES",
  "REAL ESTATE",
  "HEALTH CARE",
  "UTILITIES",
  "TELECOMMUNICATIONS",
  "ENERGY",
  "TRANSPORTATION",
] as const;

interface AddCompanyModalProps {
  open?: boolean;
  onClose?: () => void;
  onSuccess?: () => void;
}

type SyncWatchState = "idle" | "watching" | "synced" | "timeout";

export default function AddCompanyModal({
  open: controlledOpen,
  onClose,
  onSuccess,
}: AddCompanyModalProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [symbol, setSymbol] = useState("");
  const [sectorMode, setSectorMode] = useState<"AUTO" | "MANUAL">("MANUAL");
  const [sector, setSector] = useState<string>("PLANTATION");
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [watchedSymbol, setWatchedSymbol] = useState<string | null>(null);
  const [watchState, setWatchState] = useState<SyncWatchState>("idle");
  const [actionsUrl, setActionsUrl] = useState<string>(
    "https://github.com/samindamadumal/Saminda/actions"
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  const isControlled = controlledOpen !== undefined;
  const isOpen = isControlled ? controlledOpen : internalOpen;

  useEffect(() => {
    if (!isOpen || watchState !== "watching" || !watchedSymbol) return;

    let cancelled = false;
    let attempts = 0;
    const maxAttempts = 24;
    const triggeredAtIso = new Date().toISOString();

    async function checkSync() {
      if (cancelled) return;
      attempts += 1;

      const { data, error: dbErr } = await supabase
        .from("daily_valuations")
        .select("symbol, as_of_date, market_price, updated_at")
        .eq("symbol", watchedSymbol)
        .order("as_of_date", { ascending: false })
        .limit(1);

      if (cancelled) return;

      if (!dbErr && Array.isArray(data) && data.length > 0) {
        const latest = data[0] as {
          as_of_date?: string;
          market_price?: number | null;
          updated_at?: string;
        };
        const isFresh =
          !latest.updated_at || latest.updated_at >= triggeredAtIso.slice(0, 19);

        if (isFresh || latest.market_price != null) {
          setWatchState("synced");
          setStatus(
            `${watchedSymbol} synced to Supabase (as of ${latest.as_of_date || "latest"}).`
          );
          onSuccess?.();
          return;
        }
      }

      if (attempts >= maxAttempts) {
        setWatchState("timeout");
        setStatus(
          `Still running in GitHub Actions for ${watchedSymbol}. Open Actions to inspect logs.`
        );
      }
    }

    checkSync();
    const timer = window.setInterval(checkSync, 5000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [isOpen, watchState, watchedSymbol, onSuccess]);

  function handleClose() {
    setError(null);
    setStatus(null);
    setWatchState("idle");
    setWatchedSymbol(null);
    if (isControlled) {
      onClose?.();
    } else {
      setInternalOpen(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clean = symbol.trim().toUpperCase();
    if (!clean) {
      setError("Enter a CSE symbol like HPL.N0000 or COMB.X0000.");
      return;
    }

    const chosenSector = sectorMode === "MANUAL" ? sector : undefined;

    setSubmitting(true);
    setError(null);
    setStatus(null);
    setWatchState("idle");

    try {
      const res = await fetch("/api/add-company", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbol: clean,
          ...(chosenSector ? { sector: chosenSector } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to trigger sync.");
      }

      if (typeof data?.actionsUrl === "string" && data.actionsUrl.trim()) {
        setActionsUrl(data.actionsUrl.trim());
      }

      setWatchedSymbol(clean);
      setWatchState("watching");
      setStatus(
        data?.message ||
          `Triggered sync for ${clean}${chosenSector ? ` (${chosenSector})` : ""}. Watching Supabase...`
      );
      setSymbol("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to trigger sync.");
    } finally {
      setSubmitting(false);
    }
  }

  const modalContent = isOpen ? (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Sync New CSE Company</h2>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              CSE Symbol
            </label>
            <input
              type="text"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              placeholder="e.g. HPL.N0000 or COMB.X0000"
              className="w-full rounded-lg border border-emerald-500/60 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-emerald-400"
              autoFocus
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-slate-300">
                Industry Sector (drives ratio pill colors)
              </label>
              <div className="inline-flex rounded-md border border-slate-700 bg-slate-950 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setSectorMode("MANUAL")}
                  className={`rounded px-2 py-0.5 font-medium transition ${
                    sectorMode === "MANUAL"
                      ? "bg-emerald-600 text-white"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  Manual
                </button>
                <button
                  type="button"
                  onClick={() => setSectorMode("AUTO")}
                  className={`rounded px-2 py-0.5 font-medium transition ${
                    sectorMode === "AUTO"
                      ? "bg-emerald-600 text-white"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  Auto
                </button>
              </div>
            </div>

            {sectorMode === "MANUAL" ? (
              <select
                value={sector}
                onChange={(e) => setSector(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-400"
              >
                {SECTOR_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            ) : (
              <p className="rounded-lg border border-amber-500/30 bg-amber-950/30 px-3 py-2 text-[11px] text-amber-200">
                Auto-detect uses CSE metadata and may misclassify plantations, banks, or exporters. Switch to Manual to lock your sector benchmarks.
              </p>
            )}
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          {status && (
            <div
              className={`rounded-lg border px-3 py-2.5 text-xs ${
                watchState === "synced"
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                  : watchState === "timeout"
                    ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                    : "border-sky-500/40 bg-sky-500/10 text-sky-200"
              }`}
            >
              <div className="flex items-center gap-2">
                {watchState === "watching" && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                )}
                <span>{status}</span>
              </div>
              {watchedSymbol && (
                <a
                  href={actionsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-flex items-center gap-1 font-medium underline hover:text-white"
                >
                  Watch live GitHub Actions logs <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
          >
            {submitting
              ? "Triggering..."
              : watchState === "watching"
                ? "Re-trigger GitHub Actions Pipeline"
                : "Trigger GitHub Actions Pipeline"}
          </button>
        </form>
      </div>
    </div>
  ) : null;

  return (
    <>
      {!isControlled && (
        <button
          type="button"
          onClick={() => setInternalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
        >
          <Plus className="h-4 w-4" /> Add Company
        </button>
      )}
      {mounted && modalContent ? createPortal(modalContent, document.body) : null}
    </>
  );
}