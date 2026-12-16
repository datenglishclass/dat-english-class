import { NextResponse } from "next/server";
import { queryAll, queryOne } from "@/lib/db";
import { syncIeltsResults } from "@/lib/ielts-bridge";
import { newestBackupAgeDays, runBackup } from "@/lib/backup";
import { runDeadlineReminders } from "@/lib/reminders";

export const dynamic = "force-dynamic";

/**
 * Vercel Cron calls this once a day (vercel.json) so the free Supabase
 * project sees activity and is not paused after 7 idle days.
 * It also pushes deadline reminders (08:00 Vietnam time) and, on Sundays,
 * stores a full data backup (see lib/backup.ts).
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
  // Reading/Listening done on IELTS DAT English: pull scores first so nobody is reminded of work already done
  let ielts = 0;
  const linked = await queryAll<{ id: string }>("SELECT id FROM classes WHERE ielts_class_code <> ''");
  for (const c of linked) {
    try {
      ielts += (await syncIeltsResults(c.id, { force: true })).changed;
    } catch (err) {
      console.error("ielts sync failed", c.id, err);
    }
  }
  let reminders: { students: number; sent: number } | string = { students: 0, sent: 0 };
  try {
    reminders = await runDeadlineReminders();
  } catch (err) {
    console.error("deadline reminders failed", err);
    reminders = "failed";
  }
  return NextResponse.json({ ok: true, users: Number(row?.n ?? 0), backup, reminders, ielts });
}
