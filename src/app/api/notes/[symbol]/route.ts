"use client";

import { useEffect, useState } from "react";

interface CompanyNotesProps {
  symbol: string;
}

export default function CompanyNotes({ symbol }: CompanyNotesProps) {
  const [note, setNote] = useState("");
  const [savedNote, setSavedNote] = useState("");
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");

  useEffect(() => {
    let active = true;
    async function loadNote() {
      setLoading(true);
      try {
        const res = await fetch(`/api/notes/${encodeURIComponent(symbol)}`);
        if (!res.ok) throw new Error("Failed to load notes");
        const data = await res.json();
        if (active) {
          setNote(data.note ?? "");
          setSavedNote(data.note ?? "");
          setUpdatedAt(data.updated_at ?? null);
        }
      } catch {
        if (active) setStatus("error");
      } finally {
        if (active) setLoading(false);
      }
    }
    loadNote();
    return () => {
      active = false;
    };
  }, [symbol]);

  async function handleSave() {
    setSaving(true);
    setStatus("idle");
    try {
      const res = await fetch(`/api/notes/${encodeURIComponent(symbol)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note }),
      });
      if (!res.ok) throw new Error("Failed to save");
      const data = await res.json();
      setSavedNote(data.note);
      setUpdatedAt(data.updated_at);
      setStatus("saved");
      setTimeout(() => setStatus("idle"), 2500);
    } catch {
      setStatus("error");
    } finally {
      setSaving(false);
    }
  }

  const hasChanges = note !== savedNote;

  return (
    <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Analyst Notes — {symbol}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {updatedAt
              ? `Last updated ${new Date(updatedAt).toLocaleString()}`
              : "Record your investment thesis, risks, dividend notes, or next review checkpoints."}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {status === "saved" && (
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              Saved
            </span>
          )}
          {status === "error" && (
            <span className="text-xs font-medium text-red-600 dark:text-red-400">
              Error saving note
            </span>
          )}
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || loading || !hasChanges}
            className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-medium text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            {saving ? "Saving..." : hasChanges ? "Save Note" : "Up to date"}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="h-32 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
      ) : (
        <textarea
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            if (status !== "idle") setStatus("idle");
          }}
          rows={5}
          placeholder={`Write your analysis notes for ${symbol} (e.g., 10-year growth trend, debt risks, dividend payout sustainability, target entry price)...`}
          className="w-full resize-y rounded-lg border border-slate-300 bg-slate-50 p-3 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-slate-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-emerald-500"
        />
      )}

      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
        <span>Synced automatically via Supabase</span>
        <span>{note.length} characters</span>
      </div>
    </section>
  );
}