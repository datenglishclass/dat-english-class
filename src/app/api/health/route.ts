import { NextResponse } from "next/server";
import { isPostgresMode } from "@/lib/db";
import { isSupabaseStorageMode } from "@/lib/storage";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    service: "dat-english-class",
    dbMode: isPostgresMode() ? "supabase-postgres" : "local-sqlite",
    storageMode: isSupabaseStorageMode() ? "supabase-storage" : "local-disk",
    timestamp: new Date().toISOString(),
  });
}
