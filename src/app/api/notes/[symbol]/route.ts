import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ symbol: string }> }
) {
  const { symbol } = await params;
  const { data, error } = await supabase
    .from("company_notes")
    .select("note, updated_at")
    .eq("symbol", decodeURIComponent(symbol))
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    note: data?.note ?? "",
    updated_at: data?.updated_at ?? null,
  });
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ symbol: string }> }
) {
  const { symbol } = await params;
  const body = await req.json();
  const note = typeof body.note === "string" ? body.note : "";

  const { data, error } = await supabase
    .from("company_notes")
    .upsert(
      {
        symbol: decodeURIComponent(symbol),
        note,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "symbol" }
    )
    .select("note, updated_at")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data);
}