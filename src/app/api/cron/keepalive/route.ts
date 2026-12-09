import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Vercel Cron calls this once a day (vercel.json) so the free Supabase
 * project sees activity and is not paused after 7 idle days.
 * If CRON_SECRET is set, Vercel sends it and we require it.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const row = await queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM users");
  return NextResponse.json({ ok: true, users: Number(row?.n ?? 0) });
}
