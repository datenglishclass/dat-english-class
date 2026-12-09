import { NextResponse } from "next/server";
import { isPostgresMode, queryOne } from "@/lib/db";
import { storageModeLabel } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  let dbConnected = false;
  let dbError: string | null = null;
  try {
    await queryOne("SELECT 1 as ok");
    dbConnected = true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // Say what kind of problem it is without echoing server details publicly.
    dbError = /password authentication/i.test(msg)
      ? "DATABASE_URL sai mật khẩu"
      : /ENOTFOUND|getaddrinfo/i.test(msg)
        ? "DATABASE_URL sai địa chỉ máy chủ"
        : /tenant|user not found/i.test(msg)
          ? "DATABASE_URL sai tên người dùng (postgres.<project-ref>)"
          : /timeout|ECONNREFUSED|ETIMEDOUT/i.test(msg)
            ? "không kết nối được tới Supabase (hết thời gian chờ)"
            : "không kết nối được cơ sở dữ liệu";
  }

  return NextResponse.json({
    status: dbConnected ? "ok" : "degraded",
    service: "dat-english-class",
    dbMode: isPostgresMode() ? "supabase-postgres" : "local-sqlite",
    dbConnected,
    dbError,
    storageMode: storageModeLabel(),
    timestamp: new Date().toISOString(),
  });
}
