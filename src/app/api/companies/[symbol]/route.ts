import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ symbol: string }> }
) {
  const supabase = getAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Missing SUPABASE_SERVICE_ROLE_KEY on server" },
      { status: 500 }
    );
  }

  const { symbol } = await context.params;
  const cleanSymbol = decodeURIComponent(symbol).trim().toUpperCase();
  if (!cleanSymbol) {
    return NextResponse.json({ error: "Invalid symbol" }, { status: 400 });
  }

  const tables = ["daily_valuations", "annual_summary_5y", "financial_statements"];
  for (const table of tables) {
    const { error } = await supabase.from(table).delete().eq("symbol", cleanSymbol);
    if (error) {
      return NextResponse.json(
        { error: `Failed deleting from ${table}: ${error.message}` },
        { status: 500 }
      );
    }
  }

  const { error: companyError } = await supabase
    .from("companies")
    .delete()
    .eq("symbol", cleanSymbol);

  if (companyError) {
    return NextResponse.json(
      { error: `Failed deleting company: ${companyError.message}` },
      { status: 500 }
    );
  }

  return NextResponse.json({ deleted: cleanSymbol });
}