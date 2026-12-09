import { execute, queryOne } from "./db";

const WINDOW_MS = 15 * 60 * 1000;

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for") || "";
  return fwd.split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";
}

/** Minutes left on the longest lock among `keys`, or 0 if none is locked. */
export async function lockedMinutes(keys: string[]): Promise<number> {
  let worst = 0;
  for (const key of keys) {
    const row = await queryOne<{ locked_until: string | null }>(
      "SELECT locked_until FROM login_attempts WHERE key = ?",
      [key]
    );
    const until = row?.locked_until ? Date.parse(row.locked_until) : 0;
    if (until > Date.now()) worst = Math.max(worst, until - Date.now());
  }
  return worst ? Math.ceil(worst / 60000) : 0;
}

/** Count one attempt against `key`; lock it for 15 min once `limit` is hit within 15 min. */
export async function recordAttempt(key: string, limit: number): Promise<void> {
  const now = Date.now();
  const row = await queryOne<{ fails: number; first_at: string }>(
    "SELECT fails, first_at FROM login_attempts WHERE key = ?",
    [key]
  );
  const fresh = !row || now - Date.parse(row.first_at) > WINDOW_MS;
  const fails = fresh ? 1 : Number(row!.fails) + 1;
  const firstAt = fresh ? new Date(now).toISOString() : row!.first_at;
  const lockedUntil =
    fails >= limit ? new Date(now + WINDOW_MS).toISOString() : null;
  await execute(
    `INSERT INTO login_attempts (key, fails, first_at, locked_until) VALUES (?, ?, ?, ?)
     ON CONFLICT (key) DO UPDATE SET fails = excluded.fails, first_at = excluded.first_at, locked_until = excluded.locked_until`,
    [key, fails, firstAt, lockedUntil]
  );
}

export async function clearAttempts(key: string): Promise<void> {
  await execute("DELETE FROM login_attempts WHERE key = ?", [key]);
}
