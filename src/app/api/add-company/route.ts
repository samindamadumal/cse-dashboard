import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const { symbol, sector } = await req.json();

    if (!symbol || !sector) {
      return NextResponse.json(
        { error: "Symbol and sector are required." },
        { status: 400 }
      );
    }

    const owner = process.env.GITHUB_REPO_OWNER!;
    const repo = process.env.GITHUB_REPO_NAME!;
    const workflow = process.env.GITHUB_WORKFLOW_FILE!;
    const token = process.env.GITHUB_TOKEN!;

    const ghRes = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/actions/workflows/${workflow}/dispatches`,
      {
        method: "POST",
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${token}`,
          "X-GitHub-Api-Version": "2022-11-28",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ref: "main",
          inputs: {
            symbol: symbol.trim().toUpperCase(),
            sector: sector.trim().toUpperCase(),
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
      ok: true,
      message: `Triggered sync workflow for ${symbol.toUpperCase()} (${sector.toUpperCase()}). It will appear in Supabase in ~60–90 seconds.`,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}