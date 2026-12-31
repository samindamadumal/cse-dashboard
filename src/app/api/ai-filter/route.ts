import { NextRequest, NextResponse } from "next/server";

type RuleField =
  | "pe"
  | "pbv"
  | "roe_pct"
  | "roa_pct"
  | "debt_to_equity"
  | "current_ratio"
  | "fcf_per_share"
  | "market_price"
  | "ttm_eps";

type RuleOp = "gt" | "gte" | "lt" | "lte" | "eq";

type Rule = {
  field: RuleField;
  op: RuleOp;
  value: number;
  label: string;
};

type ShareClass = "ALL" | "N0000" | "X0000";

type AiFilterSpec = {
  sector: string | null; // kept for backward compatibility
  sectors: string[]; // supports multi-sector queries
  shareClass: ShareClass;
  rules: Rule[];
  sortBy: RuleField | null;
  sortDir: "asc" | "desc";
  summary: string;
};

const ALLOWED_FIELDS = new Set<RuleField>([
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

const ALLOWED_OPS = new Set<RuleOp>(["gt", "gte", "lt", "lte", "eq"]);
const ALLOWED_SHARE_CLASSES = new Set<ShareClass>(["ALL", "N0000", "X0000"]);

const FIELD_LABELS: Record<RuleField, string> = {
  pe: "P/E",
  pbv: "P/BV",
  roe_pct: "ROE %",
  roa_pct: "ROA %",
  debt_to_equity: "D/E",
  current_ratio: "Current Ratio",
  fcf_per_share: "FCF/SH",
  market_price: "Price",
  ttm_eps: "TTM EPS",
};

const OP_SYMBOLS: Record<RuleOp, string> = {
  gt: ">",
  gte: "≥",
  lt: "<",
  lte: "≤",
  eq: "=",
};

function makeRuleLabel(field: RuleField, op: RuleOp, value: number): string {
  const suffix = field === "roe_pct" || field === "roa_pct" ? "%" : "";
  return `${FIELD_LABELS[field]} ${OP_SYMBOLS[op]} ${value}${suffix}`;
}

export async function POST(req: NextRequest) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "Missing GEMINI_API_KEY" }, { status: 500 });
  }

  const bodyIn = await req.json().catch(() => ({}));
  const prompt = typeof bodyIn.prompt === "string" ? bodyIn.prompt : bodyIn.query;

  if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
    return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
  }

  const body = {
    contents: [
      {
        parts: [
          {
            text: `Convert this Colombo Stock Exchange (CSE) stock screener query into structured filter rules: "${prompt.trim()}".

Allowed fields: pe, pbv, roe_pct, roa_pct, debt_to_equity, current_ratio, fcf_per_share, market_price, ttm_eps.
Allowed ops: gt, gte, lt, lte, eq.
Allowed shareClass: ALL, N0000 (voting), X0000 (non-voting).

Common phrase mappings:
- "cheap" or "low P/E" -> pe lt 7
- "below book value" -> pbv lt 1
- "high ROE" or "strong ROE" -> roe_pct gte 15 (stored as percentage, e.g. 15 for 15%)
- "positive cash flow" -> fcf_per_share gt 0
- "negative cash flow" -> fcf_per_share lt 0
- "low debt" -> debt_to_equity lt 1
- "non-voting" or ".X" -> shareClass = X0000
- "voting" or ".N" -> shareClass = N0000
- Sectors (uppercase, e.g. BANKS, DIVERSIFIED FINANCIALS, MANUFACTURING, FOOD, BEVERAGE & TOBACCO, PLANTATION). Put all mentioned sectors in "sectors" array.
- If the user asks to sort (e.g. "lowest P/E", "highest ROE"), set sortBy and sortDir ("asc" or "desc"). Otherwise sortBy = null and sortDir = "asc".
- Write "summary" as one short, plain-English sentence describing the filter.`,
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0,
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        properties: {
          sectors: {
            type: "ARRAY",
            items: { type: "STRING" },
          },
          shareClass: { type: "STRING" },
          sortBy: { type: "STRING", nullable: true },
          sortDir: { type: "STRING" },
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
        required: ["sectors", "shareClass", "rules", "sortDir", "summary"],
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
      field: String(r.field ?? "") as RuleField,
      op: String(r.op ?? "") as RuleOp,
      value: Number(r.value),
    }))
    .filter(
      (r) =>
        ALLOWED_FIELDS.has(r.field) &&
        ALLOWED_OPS.has(r.op) &&
        Number.isFinite(r.value)
    )
    .map((r) => ({
      ...r,
      label: makeRuleLabel(r.field, r.op, r.value),
    }));

  const rawSectors = Array.isArray(obj.sectors) ? obj.sectors : [];
  const sectors = rawSectors
    .map((s) => String(s ?? "").trim().toUpperCase())
    .filter(Boolean);

  const rawShareClass = String(obj.shareClass ?? "ALL").toUpperCase() as ShareClass;
  const shareClass: ShareClass = ALLOWED_SHARE_CLASSES.has(rawShareClass)
    ? rawShareClass
    : "ALL";

  const rawSortBy = String(obj.sortBy ?? "") as RuleField;
  const sortBy: RuleField | null = ALLOWED_FIELDS.has(rawSortBy) ? rawSortBy : null;
  const sortDir: "asc" | "desc" = obj.sortDir === "desc" ? "desc" : "asc";

  const summary =
    typeof obj.summary === "string" && obj.summary.trim()
      ? obj.summary.trim()
      : prompt.trim();

  const parsed: AiFilterSpec = {
    sector: sectors[0] ?? null,
    sectors,
    shareClass,
    rules,
    sortBy,
    sortDir,
    summary,
  };

  return NextResponse.json(parsed);
}