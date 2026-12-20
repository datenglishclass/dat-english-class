import { assertTeacherOwnsClass } from "@/lib/auth";
import { queryAll } from "@/lib/db";
import { rlScoreOf, type SessionUser } from "@/lib/types";

/** An error whose text is meant for Claude (and the teacher) to read. */
export class ToolError extends Error {}

export type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Handler = (req: Request, ctx: any) => Promise<Response>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Runs one of the website's own route handlers as the signed-in teacher (see runAsUser). */
export async function call(
  handler: Handler,
  opts: {
    params?: Record<string, string>;
    query?: Record<string, string>;
    method?: string;
    body?: unknown;
  } = {}
): Promise<Json> {
  const url = new URL("http://internal/");
  for (const [k, v] of Object.entries(opts.query ?? {})) url.searchParams.set(k, v);
  const hasBody = opts.body !== undefined;
  const req = new Request(url, {
    method: opts.method ?? (hasBody ? "POST" : "GET"),
    headers: hasBody ? { "Content-Type": "application/json" } : undefined,
    body: hasBody ? JSON.stringify(opts.body) : undefined,
  });
  const res = await handler(req, { params: Promise.resolve(opts.params ?? {}) });
  const json = (await res.json().catch(() => ({}))) as Json;
  if (!res.ok) throw new ToolError(json.error || `Không thực hiện được (lỗi ${res.status}).`);
  return json;
}

// ---------- finding classes and students by name ----------

const words = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

export type Named = { id: string; name: string };

/** Exact id, then exact name, then every word of the query as a whole word ("An" is not "Lan"). */
function pick<T extends Named>(list: T[], query: string, what: string): T {
  const q = query.trim();
  const byId = list.find((x) => x.id === q);
  if (byId) return byId;
  const exact = list.filter((x) => x.name.trim().toLowerCase() === q.toLowerCase());
  const wanted = words(q);
  const hits =
    exact.length > 0
      ? exact
      : list.filter((x) => {
          const have = words(x.name);
          return wanted.length > 0 && wanted.every((w) => have.includes(w));
        });
  if (hits.length === 1) return hits[0];
  const show = (hits.length > 1 ? hits : list)
    .slice(0, 60)
    .map((x) => `${x.name} (${x.id})`)
    .join("; ");
  throw new ToolError(
    hits.length > 1
      ? `Có nhiều ${what} khớp "${q}": ${show}. Hãy dùng id.`
      : `Không tìm thấy ${what} "${q}". Đang có: ${show || "chưa có"}.`
  );
}

export async function findClass(user: SessionUser, query: string): Promise<Named> {
  const list = await queryAll<Named>("SELECT id, name FROM classes ORDER BY created_at DESC");
  const cls = pick(list, query, "lớp");
  if (!(await assertTeacherOwnsClass(user.id, cls.id))) {
    throw new ToolError("Không có quyền xem lớp này.");
  }
  return cls;
}

/** Every name must match exactly one student; repeats are dropped. */
export async function findStudents(classId: string, queries: string[]): Promise<Named[]> {
  const list = await queryAll<Named>(
    `SELECT u.id, u.name FROM class_enrollments ce JOIN users u ON u.id = ce.student_id
     WHERE ce.class_id = ? ORDER BY u.name`,
    [classId]
  );
  const found = new Map<string, Named>();
  for (const q of queries) {
    const s = pick(list, q, "học sinh");
    found.set(s.id, s);
  }
  return [...found.values()];
}

// ---------- shaping answers ----------

export const day = (v: unknown) => (typeof v === "string" && v ? v.slice(0, 10) : null);

export function clip(v: unknown, max: number): string {
  const s = String(v ?? "");
  return s.length > max ? `${s.slice(0, max)}… [còn ${s.length - max} ký tự]` : s;
}

/** Rejects 2026-02-31 and the like. */
export function realDate(v: string): string {
  const d = new Date(`${v}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) {
    throw new ToolError(`Không có ngày ${v}.`);
  }
  return v;
}

export function scoreText(r: Json): string | null {
  if (r.score === null || r.score === undefined) return null;
  return `${r.score}/${r.score_total}${r.score_band ? ` (band ${r.score_band})` : ""}`;
}

export function feedbackView(f: Json) {
  const rl = rlScoreOf(f.criteria_scores);
  return {
    feedback_id: f.id,
    status: f.status,
    by: f.teacher_name,
    sent_at: f.sent_at,
    strengths: f.strengths,
    areas_to_improve: f.areas_to_improve,
    next_action_goal: f.next_action_goal,
    scores: rl ? `${rl.correct}/${rl.total}` : f.criteria_scores,
    notes_on_quotes: f.anchors,
    require_revision: Boolean(f.require_revision),
    recheck_outcome: f.recheck_outcome,
    teacher_private_note: f.teacher_private_note,
    attached_file: f.feedback_file_name ?? null,
  };
}
