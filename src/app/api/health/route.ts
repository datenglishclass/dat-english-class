import { NextResponse } from "next/server";
import { isPostgresMode, queryOne } from "@/lib/db";
import { isSupabaseStorageMode } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  let dbConnected = false;
  let dbError: string | null = null;
  try {
    await queryOne("SELECT 1 as ok");
    dbConnected = true;
  } catch (err) {
    dbError = err instanceof Error ? err.message : String(err);
  }

  return NextResponse.json({
    status: dbConnected ? "ok" : "degraded",
    service: "dat-english-class",
    dbMode: isPostgresMode() ? "supabase-postgres" : "local-sqlite",
    dbConnected,
    dbError,
    storageMode: isSupabaseStorageMode() ? "supabase-storage" : "local-disk",
    timestamp: new Date().toISOString(),
  });
}
