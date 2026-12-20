import { NextRequest, NextResponse } from "next/server";

type Rule = {
  field:
    | "pe"
    | "pbv"
    | "roe_pct"
    | "roa_pct"
    | "debt_to_equity"
    | "current_ratio"
    | "fcf_per_share"
    | "market_price"
    | "ttm_eps";
  op: "gt" | "gte" | "lt" | "lte" | "eq";
  value: number;
};

type AiFilterSpec = {
  sector?: string | null;
  rules: Rule[];
  summary: string;
};

const ALLOWED_FIELDS = new Set<Rule["field"]>([
  "pe",
  "pbv",
  "roe_pct",
  "roa_pct",
  "debt_to_equity",
  "current_ratio",
  "fcf_per_share",
  "market_price",
  "ttm_eps",
]);

const ALLOWED_OPS = new Set<Rule["op"]>(["gt", "gte", "lt", "lte", "eq"]);

export async function POST(req: NextRequest) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "Missing GEMINI_API_KEY" }, { status: 500 });
  }

  const { prompt } = await req.json();
  if (!prompt || typeof prompt !== "string") {
    return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
  }

  const body = {
    contents: [
      {
        parts: [
          {
            text: `Convert this stock screener query into filter rules: "${prompt}".
Allowed fields: pe, pbv, roe_pct, roa_pct, debt_to_equity, current_ratio, fcf_per_share, market_price, ttm_eps.
Allowed ops: gt, gte, lt, lte, eq.
If a sector is mentioned (e.g. PLANTATION, MANUFACTURING, BANKING), uppercase it; otherwise null.`,
          },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        properties: {
          sector: { type: "STRING", nullable: true },
          summary: { type: "STRING" },
          rules: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                field: { type: "STRING" },
                op: { type: "STRING" },
                value: { type: "NUMBER" },
              },
              required: ["field", "op", "value"],
            },
          },
        },
        required: ["rules", "summary"],
      },
    },
  };

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    return NextResponse.json({ error: errText }, { status: 500 });
  }

  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(rawText);
  } catch {
    return NextResponse.json(
      { error: "Model returned invalid JSON for filter rules." },
      { status: 500 }
    );
  }

  const obj = (parsedRaw && typeof parsedRaw === "object" ? parsedRaw : {}) as Record<
    string,
    unknown
  >;
  const rawRules = Array.isArray(obj.rules) ? obj.rules : [];

  const rules: Rule[] = rawRules
    .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === "object"))
    .map((r) => ({
      field: String(r.field ?? "") as Rule["field"],
      op: String(r.op ?? "") as Rule["op"],
      value: Number(r.value),
    }))
    .filter(
      (r) =>
        ALLOWED_FIELDS.has(r.field) &&
        ALLOWED_OPS.has(r.op) &&
        Number.isFinite(r.value)
    );

  const sector =
    typeof obj.sector === "string" && obj.sector.trim()
      ? obj.sector.trim().toUpperCase()
      : null;

  const summary =
    typeof obj.summary === "string" && obj.summary.trim()
      ? obj.summary.trim()
      : prompt.trim();

  const parsed: AiFilterSpec = { sector, rules, summary };
  return NextResponse.json(parsed);
}