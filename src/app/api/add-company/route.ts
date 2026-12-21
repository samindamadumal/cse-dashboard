import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

function mapCseSector(rawSector?: string | null): string {
  const s = (rawSector || "").trim();
  if (!s) return "Diversified Financials";
  return s;
}

async function fetchCseCompanyMeta(symbol: string): Promise<{ name: string; sector: string }> {
  const fallbackShort = symbol.split(".")[0] || symbol;
  try {
    const res = await fetch("https://www.cse.lk/api/companyInfoSummery", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ symbol }),
      cache: "no-store",
    });

    if (res.ok) {
      const json = await res.json();
      const info = json?.reqSymbolInfo ?? json ?? {};
      const name =
        info?.name ||
        info?.companyName ||
        info?.securityName ||
        fallbackShort;
      const sector = mapCseSector(
        info?.gicsIndustryGroup ||
          info?.sector ||
          info?.industry ||
          info?.symbolSector
      );
      return { name: String(name).trim(), sector };
    }
  } catch {
    // Fall back gracefully if CSE endpoint blocks or times out
  }

  return { name: fallbackShort, sector: "Diversified Financials" };
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const rawSymbol = typeof body?.symbol === "string" ? body.symbol.trim().toUpperCase() : "";

    if (!rawSymbol) {
      return NextResponse.json({ error: "CSE symbol is required." }, { status: 400 });
    }

    const meta = await fetchCseCompanyMeta(rawSymbol);
    const sector =
      typeof body?.sector === "string" && body.sector.trim()
        ? body.sector.trim()
        : meta.sector;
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
      "sync-cse.yml";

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

    return NextResponse.json({
      symbol: rawSymbol,
      name: meta.name,
      sector,
      message: `Triggered sync workflow for ${rawSymbol} (${meta.name} · ${sector}). It will appear in Supabase in ~60-90 seconds.`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}