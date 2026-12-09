import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db";
import { newestBackupAgeDays, runBackup } from "@/lib/backup";

export const dynamic = "force-dynamic";

/**
 * Vercel Cron calls this once a day (vercel.json) so the free Supabase
 * project sees activity and is not paused after 7 idle days.
 * On Sundays it also stores a full data backup (see lib/backup.ts).
 * If CRON_SECRET is set, Vercel sends it and we require it.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const row = await queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM users");
  let backup: string | null = null;
  // Weekly, and never more than once in 6 days even if this URL is hit often.
  if (new Date().getUTCDay() === 0 && (await newestBackupAgeDays()) > 6) {
    try {
      backup = (await runBackup()).key;
    } catch (err) {
      console.error("weekly backup failed", err);
      backup = "failed";
    }
  }
  return NextResponse.json({ ok: true, users: Number(row?.n ?? 0), backup });
}
