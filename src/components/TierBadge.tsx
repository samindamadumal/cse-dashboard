function normalizeTier(tier?: string | null): "strong" | "fair" | "caution" | "na" {
  if (!tier) return "na";
  const key = tier.trim().toLowerCase().replace(/[\s_-]+/g, "_");

  if (key === "dark_green_1" || key === "strong" || key === "good") return "strong";
  if (key === "light_yellow_1" || key === "fair" || key === "watch") return "fair";
  if (key === "light_red_berry_1" || key === "caution" || key === "poor") return "caution";
  return "na";
}

export function getTierBorder(tier?: string | null) {
  switch (normalizeTier(tier)) {
    case "strong":
      return "border-l-emerald-600 bg-emerald-950/20";
    case "fair":
      return "border-l-amber-400 bg-amber-950/10";
    case "caution":
      return "border-l-rose-600 bg-rose-950/20";
    default:
      return "border-l-slate-600 bg-slate-900/60";
  }
}

export function TierPill({ tier }: { tier?: string | null }) {
  const normalized = normalizeTier(tier);
  if (normalized === "na") return null;

  const config =
    normalized === "strong"
      ? {
          label: "Strong",
          className: "bg-emerald-900/60 text-emerald-300 border-emerald-700",
        }
      : normalized === "fair"
      ? {
          label: "Fair",
          className: "bg-amber-900/50 text-amber-200 border-amber-700",
        }
      : {
          label: "Caution",
          className: "bg-rose-900/60 text-rose-300 border-rose-700",
        };

  return (
    <span className={`rounded border px-2 py-0.5 text-[10px] uppercase tracking-wider ${config.className}`}>
      {config.label}
    </span>
  );
}