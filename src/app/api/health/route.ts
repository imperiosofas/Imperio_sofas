import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const HEADERS = { "Cache-Control": "no-store" };
const DB_TIMEOUT_MS = 3000;

// Cheap liveness + database check: the same public, anon-granted RPC the
// catalog uses. Failures never expose error details or env values.
async function databaseUp(): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return false;
  try {
    const response = await fetch(`${url}/rest/v1/rpc/get_catalog_categories`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: "{}",
      cache: "no-store",
      signal: AbortSignal.timeout(DB_TIMEOUT_MS),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function GET() {
  if (!(await databaseUp())) {
    return NextResponse.json(
      { status: "degraded", db: "down" },
      { status: 503, headers: HEADERS },
    );
  }
  return NextResponse.json(
    { status: "ok", time: new Date().toISOString() },
    { status: 200, headers: HEADERS },
  );
}
