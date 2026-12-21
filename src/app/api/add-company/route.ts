import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const ALLOWED_SECTORS = new Set([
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
]);

function normalizeSector(rawSector?: string | null): string | null {
  const s = (rawSector || "").trim().toUpperCase().replace(/\s+/g, " ");
  if (!s) return null;

  if (s.includes("BANK")) return "BANKS";
  if (s.includes("DIVERSIFIED FINANCIAL") || s.includes("FINANCIAL SERVICES")) {
    return "DIVERSIFIED FINANCIALS";
  }
  if (s.includes("PLANTATION") || s.includes("TEA") || s.includes("RUBBER")) {
    return "PLANTATION";
  }
  if (s.includes("FOOD") || s.includes("BEVERAGE") || s.includes("TOBACCO")) {
    return "FOOD, BEVERAGE & TOBACCO";
  }
  if (s.includes("MANUFACTUR")) return "MANUFACTURING";
  if (
    s.includes("APPAREL") ||
    s.includes("TEXTILE") ||
    s.includes("CONSUMER DURABLE")
  ) {
    return "CONSUMER DURABLES & APPAREL";
  }
  if (s.includes("RETAIL") || s.includes("STAPLES")) return "RETAIL";
  if (s.includes("CAPITAL GOODS")) return "CAPITAL GOODS";
  if (s.includes("CONGLOMERATE")) return "DIVERSIFIED CONGLOMERATES";
  if (s.includes("REAL ESTATE")) return "REAL ESTATE";
  if (s.includes("HEALTH")) return "HEALTH CARE";
  if (s.includes("UTILIT")) return "UTILITIES";
  if (s.includes("TELECOM")) return "TELECOMMUNICATIONS";
  if (s.includes("ENERGY") || s.includes("OIL")) return "ENERGY";
  if (s.includes("TRANSPORT") || s.includes("LOGISTIC")) return "TRANSPORTATION";

  return ALLOWED_SECTORS.has(s) ? s : null;
}

async function fetchCseCompanyMeta(
  symbol: string
): Promise<{ name: string; sector: string | null; detected: boolean }> {
  const fallbackShort = symbol.split(".")[0] || symbol;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    const res = await fetch("https://www.cse.lk/api/companyInfoSummery", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ symbol }),
      cache: "no-store",
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (res.ok) {
      const json = await res.json();
      const info = json?.reqSymbolInfo ?? json ?? {};
      const name =
        info?.name ||
        info?.companyName ||
        info?.securityName ||
        fallbackShort;
      const mapped = normalizeSector(
        info?.gicsIndustryGroup ||
          info?.sector ||
          info?.industry ||
          info?.symbolSector
      );
      return {
        name: String(name).trim() || fallbackShort,
        sector: mapped,
        detected: Boolean(mapped),
      };
    }
  } catch {
    // Fall back without guessing Diversified Financials
  }

  return { name: fallbackShort, sector: null, detected: false };
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const rawSymbol =
      typeof body?.symbol === "string" ? body.symbol.trim().toUpperCase() : "";

    if (!rawSymbol) {
      return NextResponse.json(
        { error: "CSE symbol is required." },
        { status: 400 }
      );
    }

    const manualSector =
      typeof body?.sector === "string" && body.sector.trim()
        ? normalizeSector(body.sector) ?? body.sector.trim().toUpperCase()
        : null;

    const meta = await fetchCseCompanyMeta(rawSymbol);

    // Priority: 1) User-selected sector, 2) Verified CSE GICS mapping, 3) Existing Supabase sector, 4) UNCLASSIFIED
    let sector = manualSector ?? meta.sector;
    if (!sector) {
      const { data: existing } = await supabase
        .from("companies")
        .select("sector")
        .eq("symbol", rawSymbol)
        .maybeSingle();

      if (existing?.sector && existing.sector !== "DIVERSIFIED FINANCIALS") {
        sector = existing.sector;
      } else {
        sector = "UNCLASSIFIED";
      }
    }

    const shortCode = rawSymbol.split(".")[0] || rawSymbol;

    const { error: dbError } = await supabase.from("companies").upsert(
      {
        symbol: rawSymbol,
        short_code: shortCode,
        name: meta.name,
        sector,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "symbol" }
    );

    if (dbError) {
      return NextResponse.json(
        { error: `Supabase companies upsert failed: ${dbError.message}` },
        { status: 500 }
      );
    }

    const token = process.env.GITHUB_TOKEN;
    const repo =
      process.env.GITHUB_REPO ||
      (process.env.GITHUB_REPO_OWNER && process.env.GITHUB_REPO_NAME
        ? `${process.env.GITHUB_REPO_OWNER}/${process.env.GITHUB_REPO_NAME}`
        : process.env.GITHUB_REPO_NAME);
    const workflow =
      process.env.GITHUB_WORKFLOW_FILE ||
      process.env.GITHUB_WORKFLOW ||
      "add_cse_company.yml";

    if (!token || !repo) {
      return NextResponse.json(
        { error: "Missing GITHUB_TOKEN or GitHub repository env vars." },
        { status: 500 }
      );
    }

    const ghRes = await fetch(
      `https://api.github.com/repos/${repo}/actions/workflows/${workflow}/dispatches`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ref: "main",
          inputs: {
            symbol: rawSymbol,
            sector,
          },
        }),
      }
    );

    if (!ghRes.ok) {
      const errText = await ghRes.text();
      return NextResponse.json(
        { error: `GitHub API error: ${errText}` },
        { status: ghRes.status }
      );
    }

    const actionsUrl = `https://github.com/${repo}/actions`;

    return NextResponse.json({
      symbol: rawSymbol,
      name: meta.name,
      sector,
      sectorSource: manualSector
        ? "manual"
        : meta.detected
          ? "cse_auto"
          : "fallback",
      actionsUrl,
      message: `Triggered sync for ${rawSymbol} (${meta.name} · ${sector}). Watching Supabase...`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}