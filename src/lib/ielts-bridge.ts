import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execute, getDatabasePath, queryAll, queryOne } from "@/lib/db";

/**
 * Bridge to the IELTS DAT English app (Reading/Listening practice, its own Supabase).
 * Its SQL functions rd_dat_* (ielts-reading/server/cau-noi-dat.sql) are gated by a shared
 * secret: only its sha256 lives there, the secret itself only in IELTS_BRIDGE_SECRET here.
 *
 * Env: IELTS_BRIDGE_URL, IELTS_BRIDGE_ANON_KEY (public anon key of that project),
 *      IELTS_BRIDGE_SECRET (>= 32 chars), IELTS_APP_URL (where students take the test).
 * Local demo: IELTS_BRIDGE_MOCK=1 keeps a fake IELTS class in a JSON file next to the database.
 */

export type IeltsStudent = { id: string; name: string; datUid: string | null; hasPin: boolean };
export type IeltsClass = { code: string; name: string; students: IeltsStudent[] };
export type IeltsPassage = { n: number; title: string; count: number; minutes?: number };
export type IeltsTest = {
  id: string;
  title: string;
  skill?: string;
  group?: string;
  bank?: boolean;
  added?: number;
  passages: IeltsPassage[];
};
export type IeltsAttempt = {
  id?: string;
  testId: string;
  mode: string;
  submittedAt: number;
  score: number | null;
  total: number | null;
  band: number | null;
  practice: boolean;
  /** Per question type { got, total }; present once the bridge SQL v2 (cau-noi-dat-v2-dang-cau.sql) is run. */
  byType?: Record<string, { got: number; total: number }>;
};

export const IELTS_MODES = ["full", "p1", "p2", "p3", "p4"] as const;
export type IeltsMode = (typeof IELTS_MODES)[number];

function isMock(): boolean {
  return process.env.IELTS_BRIDGE_MOCK === "1" && process.env.VERCEL_ENV !== "production";
}

export function bridgeConfigured(): boolean {
  if (isMock()) return true;
  return Boolean(
    process.env.IELTS_BRIDGE_URL?.trim() &&
      process.env.IELTS_BRIDGE_ANON_KEY?.trim() &&
      (process.env.IELTS_BRIDGE_SECRET?.trim().length ?? 0) >= 32
  );
}

export function ieltsAppUrl(): string {
  return (process.env.IELTS_APP_URL?.trim() || "https://luyendeielts-datenglishclass.vercel.app").replace(/\/+$/, "");
}

export class BridgeError extends Error {}

async function rpc<T>(fn: string, args: Record<string, unknown>, withSecret = true): Promise<T> {
  if (!bridgeConfigured()) {
    throw new BridgeError("Cầu nối với IELTS DAT English chưa được cài trên máy chủ.");
  }
  if (isMock()) return mockRpc(fn, args) as T;
  const base = process.env.IELTS_BRIDGE_URL!.trim().replace(/\/+$/, "");
  const key = process.env.IELTS_BRIDGE_ANON_KEY!.trim();
  const body = withSecret ? { p_secret: process.env.IELTS_BRIDGE_SECRET!.trim(), ...args } : args;
  let res: Response;
  try {
    res = await fetch(`${base}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: key, Authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new BridgeError("Không kết nối được IELTS DAT English. Thử lại sau ít phút.");
  }
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const msg = (data as { message?: string } | null)?.message || "";
    if (/could not find the function|does not exist/i.test(msg)) {
      throw new BridgeError("Máy chủ IELTS DAT English chưa chạy tệp server/cau-noi-dat.sql.");
    }
    throw new BridgeError(`IELTS DAT English trả lỗi ${res.status}.`);
  }
  const err = (data as { error?: string } | null)?.error;
  if (err) throw new BridgeError(err);
  return data as T;
}

export const linkIeltsClass = (code: string, pin: string) =>
  rpc<IeltsClass>("rd_dat_link", { p_code: code, p_pin: pin });

export const getIeltsClass = (code: string) => rpc<IeltsClass>("rd_dat_class", { p_code: code });

export async function listIeltsTests(code: string): Promise<IeltsTest[]> {
  const r = await rpc<{ tests: IeltsTest[] }>("rd_dat_tests", { p_code: code });
  return (r.tests || []).filter((t) => t && typeof t.id === "string" && Array.isArray(t.passages));
}

export const mapIeltsStudent = (code: string, uid: string, name: string, studentId: string | null) =>
  rpc<{ studentId: string; name: string; created: boolean }>("rd_dat_map", {
    p_code: code,
    p_uid: uid,
    p_name: name,
    p_student: studentId,
  });

export const unmapIeltsStudent = (code: string, uid: string) =>
  rpc<{ ok: boolean }>("rd_dat_unmap", { p_code: code, p_uid: uid });

export const ieltsTicket = (code: string, uid: string, name: string) =>
  rpc<{ ticket: string; name: string; created: boolean }>("rd_dat_ticket", {
    p_code: code,
    p_uid: uid,
    p_name: name,
  });

export async function ieltsResults(code: string, uids: string[]) {
  const r = await rpc<{ students: Array<{ datUid: string; attempts: IeltsAttempt[] }> }>(
    "rd_dat_results",
    { p_code: code, p_uids: uids }
  );
  return r.students || [];
}

/** `backId` = this app's homework id, so the "Về lớp DAT" button lands back on it. */
export function testUrl(ticket: string, testId: string, mode: string, backId = ""): string {
  const back = /^[A-Za-z0-9_-]{3,60}$/.test(backId) ? `/${backId}` : "";
  return `${ieltsAppUrl()}/#/dat/${encodeURIComponent(ticket)}/${encodeURIComponent(testId)}/${mode}${back}`;
}

export function skillOfTest(t: IeltsTest): "reading" | "listening" {
  return t.skill === "listening" ? "listening" : "reading";
}

export function modeLabel(skill: string, mode: string, passages?: number): string {
  if (mode === "full") return passages ? `Full test (${passages} ${skill === "listening" ? "part" : "passage"})` : "Full test";
  return `${skill === "listening" ? "Part" : "Passage"} ${mode.slice(1)}`;
}

/* ---------------- results → homework ---------------- */

const SYNC_GAP_MS = 60_000;

type OpenRow = {
  sa_id: string;
  student_id: string;
  status: string;
  score: number | null;
  ielts_test_id: string;
  ielts_mode: string;
  created_at: string;
};

/**
 * Pulls finished attempts for this class's Reading/Listening homework and records the best
 * real-exam score made after the homework was given. Throttled per class unless forced.
 * Returns how many rows changed.
 */
export async function syncIeltsResults(
  classId: string,
  opts: { force?: boolean; studentId?: string } = {}
): Promise<{ changed: number; skipped?: string }> {
  if (!bridgeConfigured()) return { changed: 0, skipped: "not_configured" };
  const cls = await queryOne<{ ielts_class_code: string; ielts_synced_at: string | null }>(
    "SELECT ielts_class_code, ielts_synced_at FROM classes WHERE id = ?",
    [classId]
  );
  if (!cls?.ielts_class_code) return { changed: 0, skipped: "not_linked" };
  if (
    !opts.force &&
    !opts.studentId &&
    cls.ielts_synced_at &&
    Date.now() - Date.parse(cls.ielts_synced_at) < SYNC_GAP_MS
  ) {
    return { changed: 0, skipped: "recent" };
  }

  const rows = await queryAll<OpenRow>(
    `SELECT sa.id as sa_id, sa.student_id, sa.status, sa.score, a.ielts_test_id, a.ielts_mode, a.created_at
     FROM student_assignments sa
     JOIN assignments a ON a.id = sa.assignment_id
     WHERE sa.class_id = ? AND a.skill IN ('reading', 'listening') AND a.ielts_test_id <> ''
       ${opts.studentId ? "AND sa.student_id = ?" : ""}`,
    opts.studentId ? [classId, opts.studentId] : [classId]
  );
  if (!opts.studentId) {
    await execute("UPDATE classes SET ielts_synced_at = ? WHERE id = ?", [new Date().toISOString(), classId]);
  }
  if (rows.length === 0) return { changed: 0 };

  const uids = [...new Set(rows.map((r) => r.student_id))];
  const students = await ieltsResults(cls.ielts_class_code, uids);
  const byUid = new Map(students.map((s) => [s.datUid, s.attempts || []]));

  let changed = 0;
  const now = new Date().toISOString();
  for (const r of rows) {
    const since = Date.parse(r.created_at) - 5 * 60_000; // small clock-skew allowance
    let best: IeltsAttempt | null = null;
    for (const a of byUid.get(r.student_id) || []) {
      if (a.practice || a.testId !== r.ielts_test_id || a.mode !== r.ielts_mode) continue;
      if (typeof a.score !== "number" || typeof a.submittedAt !== "number" || a.submittedAt < since) continue;
      if (!best || a.score > (best.score ?? -1)) best = a;
    }
    if (!best) continue;
    if (r.status === "completed" && r.score === best.score) continue;
    await execute(
      `UPDATE student_assignments
       SET status = 'completed', score = ?, score_total = ?, score_band = ?, scored_at = ?, updated_at = ?
       WHERE id = ?`,
      [
        best.score,
        best.total,
        typeof best.band === "number" ? best.band.toFixed(1) : null,
        new Date(best.submittedAt).toISOString(),
        now,
        r.sa_id,
      ]
    );
    changed += 1;
  }
  return { changed };
}

/** Student side: refresh every linked class this student is in (cheap when nothing is open). */
const studentSyncedAt = new Map<string, number>();

export async function syncStudentIelts(studentId: string): Promise<number> {
  if (!bridgeConfigured()) return 0;
  const last = studentSyncedAt.get(studentId) ?? 0;
  if (Date.now() - last < 30_000) return 0;
  studentSyncedAt.set(studentId, Date.now());
  const classes = await queryAll<{ class_id: string }>(
    `SELECT DISTINCT sa.class_id FROM student_assignments sa
     JOIN assignments a ON a.id = sa.assignment_id
     JOIN classes c ON c.id = sa.class_id
     WHERE sa.student_id = ? AND a.ielts_test_id <> '' AND c.ielts_class_code <> ''
       AND sa.status <> 'completed'`,
    [studentId]
  );
  let changed = 0;
  for (const c of classes) {
    try {
      changed += (await syncIeltsResults(c.class_id, { studentId })).changed;
    } catch {
      /* the other app being down must not break this page */
    }
  }
  return changed;
}

/* ---------------- local demo mock ---------------- */

type MockDb = {
  classes: Record<string, { name: string; pin: string; students: IeltsStudent[] }>;
  tests: IeltsTest[];
  attempts: Record<string, IeltsAttempt[]>;
  tickets: Record<string, string>;
};

function mockPath(): string {
  return path.join(path.dirname(getDatabasePath()), "ielts-mock.json");
}

function mockLoad(): MockDb {
  try {
    return JSON.parse(fs.readFileSync(mockPath(), "utf8")) as MockDb;
  } catch {
    const p = (n: number, title: string, count: number) => ({ n, title, count, minutes: 20 });
    return {
      classes: {
        DEMO1: { name: "Lớp IELTS thử", pin: "123456", students: [] },
      },
      tests: [
        { id: "vol09-t01", title: "VOL 09 · Test 1", skill: "reading", group: "VOL 09", passages: [p(1, "The Glass Age", 13), p(2, "Sleep and Memory", 13), p(3, "Urban Bees", 14)] },
        { id: "c21-t1-listening", title: "Cambridge 21 · Test 1", skill: "listening", passages: [p(1, "Part 1", 10), p(2, "Part 2", 10), p(3, "Part 3", 10), p(4, "Part 4", 10)] },
      ],
      attempts: {},
      tickets: {},
    };
  }
}

function mockSave(db: MockDb) {
  fs.writeFileSync(mockPath(), JSON.stringify(db, null, 2));
}

function mockRpc(fn: string, a: Record<string, unknown>): unknown {
  const db = mockLoad();
  const code = String(a.p_code || "").trim().toUpperCase();
  const cls = db.classes[code];
  const out = (v: unknown) => {
    mockSave(db);
    return v;
  };
  if (fn !== "rd_dat_redeem" && !cls) throw new BridgeError(`Không tìm thấy lớp ${code}. Kiểm tra lại mã lớp nhé.`);
  switch (fn) {
    case "rd_dat_link":
      if (a.p_pin !== cls.pin) throw new BridgeError("Mã PIN giáo viên không đúng.");
      return out({ code, name: cls.name, students: cls.students });
    case "rd_dat_class":
      return out({ code, name: cls.name, students: cls.students });
    case "rd_dat_tests":
      return out({ tests: db.tests });
    case "rd_dat_unmap":
      for (const s of cls.students) if (s.datUid === a.p_uid) s.datUid = null;
      return out({ ok: true });
    case "rd_dat_map":
    case "rd_dat_ticket": {
      const uid = String(a.p_uid);
      const name = String(a.p_name || "Học sinh");
      let s =
        (a.p_student ? cls.students.find((x) => x.id === a.p_student) : undefined) ||
        cls.students.find((x) => x.datUid === uid) ||
        cls.students.find((x) => !x.datUid && x.name.toLowerCase() === name.toLowerCase());
      let created = false;
      if (s && s.datUid && s.datUid !== uid) throw new BridgeError(`Em ${s.name} đã được nối với một học sinh khác bên app lớp.`);
      if (!s) {
        s = { id: crypto.randomUUID(), name, datUid: uid, hasPin: false };
        cls.students.push(s);
        created = true;
      }
      for (const x of cls.students) if (x.datUid === uid && x !== s) x.datUid = null;
      s.datUid = uid;
      if (fn === "rd_dat_map") return out({ studentId: s.id, name: s.name, created });
      const ticket = crypto.randomBytes(24).toString("hex");
      db.tickets[ticket] = s.id;
      return out({ ticket, name: s.name, created });
    }
    case "rd_dat_results": {
      const uids = (a.p_uids as string[]) || [];
      return out({
        students: cls.students
          .filter((s) => s.datUid && uids.includes(s.datUid))
          .map((s) => ({ datUid: s.datUid, attempts: db.attempts[s.datUid!] || [] })),
      });
    }
    default:
      throw new BridgeError(`mock: ${fn} chưa có`);
  }
}
