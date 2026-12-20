import { gzipSync } from "node:zlib";
import { APP_TABLES, queryAll } from "./db";
import { isR2Mode, r2Delete, r2List } from "./r2";
import { savePrivateFile } from "./storage";

/** Tables worth keeping; sessions, counters and phone subscriptions are throwaway. */
const SKIP = new Set([
  "sessions",
  "login_attempts",
  "message_reads",
  "push_subscriptions",
  "notify_log",
  "oauth_codes",
  "mcp_grants",
]);
const KEEP_LATEST = 12; // about three months of weekly backups
export const BACKUP_PREFIX = "backups/";

export type BackupResult = { key: string; bytes: number; rows: Record<string, number> };

/** Dump every table as JSON, gzip it and store it next to the class files. */
export async function runBackup(): Promise<BackupResult> {
  const tables: Record<string, unknown[]> = {};
  const rows: Record<string, number> = {};
  for (const table of APP_TABLES) {
    if (SKIP.has(table)) continue;
    tables[table] = await queryAll(`SELECT * FROM ${table}`);
    rows[table] = tables[table].length;
  }
  const payload = {
    app: "dat-english-class",
    format: 1,
    createdAt: new Date().toISOString(),
    rows,
    tables,
  };
  const data = gzipSync(Buffer.from(JSON.stringify(payload), "utf8"));
  const stamp = payload.createdAt.replace(/[:.]/g, "-");
  const key = `${BACKUP_PREFIX}backup-${stamp}.json.gz`;
  await savePrivateFile(key, data, "application/gzip");

  if (isR2Mode()) {
    const all = await r2List(BACKUP_PREFIX);
    for (const old of all.slice(0, Math.max(0, all.length - KEEP_LATEST))) {
      await r2Delete(old).catch(() => {});
    }
  }
  return { key, bytes: data.length, rows };
}

export async function listBackups(): Promise<string[]> {
  if (!isR2Mode()) return [];
  return (await r2List(BACKUP_PREFIX)).reverse();
}

/** Age in days of the newest backup (Infinity when there is none). */
export async function newestBackupAgeDays(): Promise<number> {
  const [latest] = await listBackups();
  const m = latest?.match(/backup-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})/);
  if (!m) return Infinity;
  const at = Date.parse(`${m[1]}T${m[2]}:${m[3]}:00Z`);
  return (Date.now() - at) / 86_400_000;
}
