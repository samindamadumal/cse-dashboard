"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Plus, X } from "lucide-react";

interface AddCompanyModalProps {
  open?: boolean;
  onClose?: () => void;
  onSuccess?: () => void;
}

export default function AddCompanyModal({
  open: controlledOpen,
  onClose,
  onSuccess,
}: AddCompanyModalProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [symbol, setSymbol] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isControlled = controlledOpen !== undefined;
  const isOpen = isControlled ? controlledOpen : internalOpen;

  function handleClose() {
    setError(null);
    setStatus(null);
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
      setError("Enter a CSE symbol like HPL.N0000 or COCR.N0000.");
      return;
    }

    setSubmitting(true);
    setError(null);
    setStatus(null);

    try {
      const res = await fetch("/api/add-company", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol: clean }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to trigger sync.");
      }
      setStatus(data?.message || `Triggered sync for ${clean}.`);
      setSymbol("");
      onSuccess?.();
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
              placeholder="e.g. HPL.N0000"
              className="w-full rounded-lg border border-emerald-500/60 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-emerald-400"
              autoFocus
            />
            <p className="mt-1.5 text-[11px] text-slate-400">
              Company name and CSE GICS industry sector are detected automatically.
            </p>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          {status && (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
              {status}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
          >
            {submitting ? "Detecting & Triggering..." : "Trigger GitHub Actions Pipeline"}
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