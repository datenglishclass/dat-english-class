import crypto from "node:crypto";
import { execute, queryAll, queryOne, transaction, type Statement } from "../db";
import type { SessionUser } from "../types";
import {
  EMPTY_SRS,
  GAME_IDS,
  LEITNER_DAYS,
  LIMITS,
  MASTERED_BOX,
  MAX_BOX,
  ON_TIME_XP,
  VOCAB_BADGES,
  addDays,
  baseXp,
  currentStreak,
  monthStart,
  normalizeItems,
  vnDay,
  vnDayStartIso,
  vnHour,
  weekStart,
  type SrsSummary,
  type VocabBadgeDef,
  type VocabDraftItem,
} from "./shared";

/* ------------------------------------------------------------------ */
/* Types sent to the browser                                          */
/* ------------------------------------------------------------------ */

export interface VocabSetSummary {
  id: string;
  kind: "class" | "personal";
  title: string;
  note: string;
  itemCount: number;
  mastered: number;
  /** words of this set due for review today */
  due: number;
  shared: boolean;
  ownerId: string;
  ownerName: string;
  classId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface VocabItem {
  id: string;
  term: string;
  meaning: string;
  ipa: string;
  pos: string;
  example: string;
  box: number;
  /** next review (ISO); null for a word the student has never answered */
  due: string | null;
}

export interface RaceGhost {
  name: string;
  correct: number;
  color: string;
  isMe: boolean;
}

export interface LeaderRow {
  rank: number;
  studentId: string;
  name: string;
  avatarColor: string;
  xp: number;
  plays: number;
  badges: number;
  isMe: boolean;
}

type SetRow = {
  id: string;
  owner_id: string;
  class_id: string | null;
  kind: "class" | "personal";
  title: string;
  note: string;
  shared: number;
  item_count: number;
  created_at: string;
  updated_at: string;
  owner_name?: string;
};

export class VocabError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const MAX_PERSONAL_SETS = 30;
const DAILY_XP_CAP = 1500;

function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

function marks(n: number): string {
  return Array.from({ length: n }, () => "?").join(", ");
}

function toSummary(r: SetRow, mastered = 0, due = 0): VocabSetSummary {
  return {
    id: r.id,
    kind: r.kind,
    title: r.title,
    note: r.note,
    itemCount: Number(r.item_count) || 0,
    mastered,
    due,
    shared: Number(r.shared) === 1,
    ownerId: r.owner_id,
    ownerName: r.owner_name ?? "",
    classId: r.class_id,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/* ------------------------------------------------------------------ */
/* Classes and access                                                  */
/* ------------------------------------------------------------------ */

export async function studentClasses(studentId: string): Promise<Array<{ id: string; name: string }>> {
  return queryAll<{ id: string; name: string }>(
    `SELECT c.id, c.name FROM class_enrollments e JOIN classes c ON c.id = e.class_id
     WHERE e.student_id = ? ORDER BY e.joined_at DESC`,
    [studentId]
  );
}

export async function allClasses(): Promise<Array<{ id: string; name: string }>> {
  return queryAll<{ id: string; name: string }>(
    "SELECT id, name FROM classes ORDER BY created_at DESC"
  );
}

async function loadSet(id: string): Promise<SetRow | undefined> {
  return queryOne<SetRow>(
    `SELECT s.*, u.name AS owner_name FROM vocab_sets s JOIN users u ON u.id = s.owner_id WHERE s.id = ?`,
    [id]
  );
}

async function canRead(user: SessionUser, set: SetRow): Promise<boolean> {
  if (user.role === "teacher") return true;
  if (set.owner_id === user.id) return true;
  if (!set.class_id) return false;
  if (set.kind === "personal" && Number(set.shared) !== 1) return false;
  const row = await queryOne(
    "SELECT 1 AS ok FROM class_enrollments WHERE class_id = ? AND student_id = ?",
    [set.class_id, user.id]
  );
  return Boolean(row);
}

function canEdit(user: SessionUser, set: SetRow): boolean {
  if (user.role === "teacher") return true;
  return set.kind === "personal" && set.owner_id === user.id;
}

/** A play slow enough to be real; the others earn nothing and set no record. */
const REAL_PLAY = "(duration_ms >= total * 350 AND (game <> 'race' OR duration_ms <= 70000))";

/** Ids of every set this student may play (own, their classes', shared in their classes). */
async function readableSetIds(studentId: string): Promise<Set<string>> {
  const rows = await queryAll<{ id: string }>(
    `SELECT s.id FROM vocab_sets s
     WHERE s.owner_id = ?
        OR (s.class_id IN (SELECT class_id FROM class_enrollments WHERE student_id = ?)
            AND (s.kind = 'class' OR s.shared = 1))`,
    [studentId, studentId]
  );
  return new Set(rows.map((r) => r.id));
}

async function resolveClass(user: SessionUser, wanted: string | null | undefined): Promise<string | null> {
  if (user.role === "teacher") {
    if (!wanted) return null;
    const row = await queryOne("SELECT id FROM classes WHERE id = ?", [wanted]);
    return row ? wanted : null;
  }
  const classes = await studentClasses(user.id);
  if (wanted && classes.some((c) => c.id === wanted)) return wanted;
  return classes[0]?.id ?? null;
}

async function progressBySet(studentId: string, setIds: string[]): Promise<Map<string, { mastered: number; due: number }>> {
  const out = new Map<string, { mastered: number; due: number }>();
  if (setIds.length === 0) return out;
  const rows = await queryAll<{ set_id: string; mastered: number; due: number }>(
    `SELECT i.set_id,
            SUM(CASE WHEN p.box >= ? THEN 1 ELSE 0 END) AS mastered,
            SUM(CASE WHEN p.due_at <= ? THEN 1 ELSE 0 END) AS due
     FROM vocab_progress p JOIN vocab_items i ON i.id = p.item_id
     WHERE p.student_id = ? AND i.set_id IN (${marks(setIds.length)})
     GROUP BY i.set_id`,
    [MASTERED_BOX, new Date().toISOString(), studentId, ...setIds]
  );
  for (const r of rows) out.set(r.set_id, { mastered: Number(r.mastered ?? 0), due: Number(r.due ?? 0) });
  return out;
}

/* ------------------------------------------------------------------ */
/* Sets: read, create, edit, delete                                    */
/* ------------------------------------------------------------------ */

export async function getSetDetail(user: SessionUser, setId: string, classIdWanted?: string | null) {
  const set = await loadSet(setId);
  if (!set || !(await canRead(user, set))) throw new VocabError(404, "Không tìm thấy bộ từ này.");

  const items = await queryAll<{
    id: string;
    term: string;
    meaning: string;
    ipa: string;
    pos: string;
    example: string;
    box: number | null;
    due_at: string | null;
  }>(
    `SELECT i.id, i.term, i.meaning, i.ipa, i.pos, i.example, p.box, p.due_at
     FROM vocab_items i
     LEFT JOIN vocab_progress p ON p.item_id = i.id AND p.student_id = ?
     WHERE i.set_id = ? ORDER BY i.order_index`,
    [user.id, setId]
  );

  // Race ghosts: best "Đua 60 giây" of classmates on this set, and my own best.
  const classId = await resolveClass(user, classIdWanted ?? set.class_id);
  let ghosts: RaceGhost[] = [];
  if (classId) {
    const rows = await queryAll<{ student_id: string; name: string; avatar_color: string; best: number }>(
      `SELECT p.student_id, u.name, u.avatar_color, MAX(p.correct) AS best
       FROM vocab_plays p JOIN users u ON u.id = p.student_id
       WHERE p.set_id = ? AND p.game = 'race' AND p.class_id = ? AND ${REAL_PLAY}
         AND p.student_id NOT IN (SELECT student_id FROM vocab_hidden)
       GROUP BY p.student_id, u.name, u.avatar_color
       ORDER BY best DESC LIMIT 6`,
      [setId, classId]
    );
    const others = rows.filter((r) => r.student_id !== user.id).slice(0, 3);
    const mine = rows.find((r) => r.student_id === user.id);
    ghosts = others.map((r) => ({
      name: r.name,
      correct: Number(r.best),
      color: r.avatar_color || "#BFD7FF",
      isMe: false,
    }));
    if (mine) ghosts.push({ name: "Kỷ lục", correct: Number(mine.best), color: "#FFFFFF", isMe: true });
  }

  const mastered = items.filter((i) => Number(i.box ?? 0) >= MASTERED_BOX).length;
  const nowIso = new Date().toISOString();
  const dueNow = items.filter((i) => i.due_at && i.due_at <= nowIso).length;
  return {
    set: { ...toSummary(set, mastered, dueNow), canEdit: canEdit(user, set) },
    items: items.map<VocabItem>((i) => ({
      id: i.id,
      term: i.term,
      meaning: i.meaning,
      ipa: i.ipa,
      pos: i.pos,
      example: i.example,
      box: Number(i.box ?? 0),
      due: i.due_at ?? null,
    })),
    ghosts,
    classId,
  };
}

/** The writes that make a set hold exactly `items`; words in `have` keep their id, so their progress stays. */
function itemWrites(setId: string, items: Array<VocabDraftItem & { id?: string }>, have: Set<string>): Statement[] {
  const keep = new Set<string>();
  const rows = items.map((it, i) => {
    // A word sent twice with one id: the second copy becomes a new word.
    const id = it.id && have.has(it.id) && !keep.has(it.id) ? it.id : newId("vi");
    keep.add(id);
    return [id, setId, i + 1, it.term, it.meaning, it.ipa, it.pos, it.example];
  });
  return [
    {
      sql: `DELETE FROM vocab_items WHERE set_id = ? AND id NOT IN (${marks(keep.size)})`,
      params: [setId, ...keep],
    },
    {
      sql: `INSERT INTO vocab_items (id, set_id, order_index, term, meaning, ipa, pos, example)
            VALUES ${rows.map(() => "(?, ?, ?, ?, ?, ?, ?, ?)").join(", ")}
            ON CONFLICT (id) DO UPDATE SET order_index = excluded.order_index, term = excluded.term,
              meaning = excluded.meaning, ipa = excluded.ipa, pos = excluded.pos, example = excluded.example`,
      params: rows.flat(),
    },
    {
      sql: "UPDATE vocab_sets SET item_count = ?, updated_at = ? WHERE id = ?",
      params: [items.length, new Date().toISOString(), setId],
    },
  ];
}

function readItems(raw: unknown): Array<VocabDraftItem & { id?: string }> {
  const list = Array.isArray(raw) ? raw.slice(0, LIMITS.items) : [];
  const out: Array<VocabDraftItem & { id?: string }> = [];
  for (const r of list) {
    const clean = normalizeItems([r])[0];
    if (!clean) continue;
    const id = (r as Record<string, unknown> | null)?.id;
    out.push({ ...clean, id: typeof id === "string" ? id : undefined });
  }
  return out;
}

function readTitle(body: Record<string, unknown>): { title: string; note: string } {
  const title = String(body.title ?? "").replace(/\s+/g, " ").trim().slice(0, LIMITS.title);
  const note = String(body.note ?? "").replace(/\s+/g, " ").trim().slice(0, LIMITS.note);
  if (!title) throw new VocabError(400, "Bộ từ cần có tên.");
  return { title, note };
}

export async function createSets(user: SessionUser, body: Record<string, unknown>) {
  const { title, note } = readTitle(body);
  const items = readItems(body.items);
  if (items.length === 0) throw new VocabError(400, "Bộ từ cần ít nhất 1 từ có cả nghĩa.");
  const now = new Date().toISOString();
  const created: string[] = [];

  if (user.role === "teacher") {
    const classIds = Array.isArray(body.classIds) ? body.classIds.map(String) : [];
    if (classIds.length === 0) throw new VocabError(400, "Chọn ít nhất một lớp.");
    for (const classId of [...new Set(classIds)].slice(0, 20)) {
      const ok = await queryOne("SELECT id FROM classes WHERE id = ?", [classId]);
      if (!ok) continue;
      const id = newId("vs");
      await transaction([
        {
          sql: `INSERT INTO vocab_sets (id, owner_id, class_id, kind, title, note, shared, item_count, created_at, updated_at)
         VALUES (?, ?, ?, 'class', ?, ?, 0, 0, ?, ?)`,
          params: [id, user.id, classId, title, note, now, now],
        },
        ...itemWrites(id, items, new Set()),
      ]);
      created.push(id);
    }
    if (created.length === 0) throw new VocabError(400, "Không tìm thấy lớp đã chọn.");
    return { ids: created, newBadges: [] as VocabBadgeDef[] };
  }

  const count = await queryOne<{ n: number }>(
    "SELECT COUNT(*) AS n FROM vocab_sets WHERE owner_id = ? AND kind = 'personal'",
    [user.id]
  );
  if (Number(count?.n ?? 0) >= MAX_PERSONAL_SETS) {
    throw new VocabError(400, `Mỗi em tạo tối đa ${MAX_PERSONAL_SETS} bộ từ. Xóa bớt bộ cũ rồi tạo tiếp nhé.`);
  }
  const classId = await resolveClass(user, typeof body.classId === "string" ? body.classId : null);
  const shared = body.shared === true && classId ? 1 : 0;
  const id = newId("vs");
  await transaction([
    {
      sql: `INSERT INTO vocab_sets (id, owner_id, class_id, kind, title, note, shared, item_count, created_at, updated_at)
     VALUES (?, ?, ?, 'personal', ?, ?, ?, 0, ?, ?)`,
      params: [id, user.id, classId, title, note, shared, now, now],
    },
    ...itemWrites(id, items, new Set()),
  ]);
  const newBadges = await awardSetBadges(user.id, items.length, shared === 1);
  return { ids: [id], newBadges };
}

export async function updateSet(user: SessionUser, setId: string, body: Record<string, unknown>) {
  const set = await loadSet(setId);
  if (!set || !(await canRead(user, set))) throw new VocabError(404, "Không tìm thấy bộ từ này.");
  if (!canEdit(user, set)) throw new VocabError(403, "Em không sửa được bộ từ này.");

  let newBadges: VocabBadgeDef[] = [];
  const now = new Date().toISOString();
  if (body.title !== undefined) {
    const { title, note } = readTitle(body);
    await execute("UPDATE vocab_sets SET title = ?, note = ?, updated_at = ? WHERE id = ?", [title, note, now, setId]);
  }
  if (body.shared !== undefined && set.kind === "personal" && user.id === set.owner_id) {
    const shared = body.shared === true && set.class_id ? 1 : 0;
    await execute("UPDATE vocab_sets SET shared = ?, updated_at = ? WHERE id = ?", [shared, now, setId]);
  }
  if (body.items !== undefined) {
    const items = readItems(body.items);
    if (items.length === 0) throw new VocabError(400, "Bộ từ cần ít nhất 1 từ có cả nghĩa.");
    const existing = await queryAll<{ id: string }>("SELECT id FROM vocab_items WHERE set_id = ?", [setId]);
    await transaction(itemWrites(setId, items, new Set(existing.map((r) => r.id))));
  }
  if (set.kind === "personal" && user.id === set.owner_id) {
    const fresh = await loadSet(setId);
    newBadges = await awardSetBadges(user.id, Number(fresh?.item_count ?? 0), Number(fresh?.shared) === 1);
  }
  return { ok: true, newBadges };
}

export async function deleteSet(user: SessionUser, setId: string) {
  const set = await loadSet(setId);
  if (!set || !(await canRead(user, set))) throw new VocabError(404, "Không tìm thấy bộ từ này.");
  if (!canEdit(user, set)) throw new VocabError(403, "Em không xóa được bộ từ này.");
  await execute("DELETE FROM vocab_sets WHERE id = ?", [setId]);
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Badges                                                              */
/* ------------------------------------------------------------------ */

async function grant(studentId: string, ids: string[]): Promise<VocabBadgeDef[]> {
  if (ids.length === 0) return [];
  const have = await queryAll<{ badge_id: string }>(
    `SELECT badge_id FROM vocab_badges WHERE student_id = ? AND badge_id IN (${marks(ids.length)})`,
    [studentId, ...ids]
  );
  const owned = new Set(have.map((r) => r.badge_id));
  const fresh: VocabBadgeDef[] = [];
  const now = new Date().toISOString();
  for (const id of ids) {
    if (owned.has(id)) continue;
    const res = await execute(
      "INSERT INTO vocab_badges (student_id, badge_id, earned_at) VALUES (?, ?, ?) ON CONFLICT (student_id, badge_id) DO NOTHING",
      [studentId, id, now]
    );
    const def = VOCAB_BADGES.find((b) => b.id === id);
    if (res.changes > 0 && def) fresh.push(def);
  }
  return fresh;
}

async function awardSetBadges(studentId: string, itemCount: number, shared: boolean) {
  const ids: string[] = [];
  if (itemCount >= 10) ids.push("creator");
  if (shared) ids.push("sharer");
  return grant(studentId, ids);
}

export async function badgesOf(studentId: string): Promise<Array<{ id: string; earnedAt: string }>> {
  const rows = await queryAll<{ badge_id: string; earned_at: string }>(
    "SELECT badge_id, earned_at FROM vocab_badges WHERE student_id = ? ORDER BY earned_at",
    [studentId]
  );
  return rows.map((r) => ({ id: r.badge_id, earnedAt: r.earned_at }));
}

async function playDays(studentId: string): Promise<string[]> {
  const rows = await queryAll<{ day: string }>(
    `SELECT DISTINCT day FROM vocab_plays WHERE student_id = ? AND ${REAL_PLAY} ORDER BY day DESC LIMIT 400`,
    [studentId]
  );
  return rows.map((r) => r.day);
}

async function totalXp(studentId: string): Promise<number> {
  const row = await queryOne<{ xp: number | null }>(
    "SELECT SUM(xp) AS xp FROM vocab_plays WHERE student_id = ?",
    [studentId]
  );
  return Number(row?.xp ?? 0);
}

async function masteredTotal(studentId: string): Promise<number> {
  const row = await queryOne<{ n: number }>(
    `SELECT COUNT(*) AS n FROM vocab_progress WHERE student_id = ? AND box >= ${MASTERED_BOX}`,
    [studentId]
  );
  return Number(row?.n ?? 0);
}

/* ------------------------------------------------------------------ */
/* Recording a play                                                    */
/* ------------------------------------------------------------------ */

function int(v: unknown, min: number, max: number): number {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

/** Row id of a play: the same play sent again by the same student gets the same id. */
function playRowId(studentId: string, playId: unknown): string {
  if (typeof playId !== "string" || !/^[\w-]{8,64}$/.test(playId)) return newId("vp");
  return `vp-${crypto.createHash("sha256").update(`${studentId}:${playId}`).digest("hex").slice(0, 24)}`;
}

type PlayRow = {
  game: string;
  correct: number;
  total: number;
  max_combo: number;
  duration_ms: number;
  xp: number;
  created_at: string;
};

const isTooFast = (game: string, total: number, durationMs: number) =>
  durationMs < total * 350 || (game === "race" && durationMs > 70_000);

/**
 * Save one play. The browser sends a play again when the network drops, so a
 * play already saved is answered from its row and never counted twice.
 */
export async function recordPlay(user: SessionUser, body: Record<string, unknown>) {
  if (user.role !== "student") throw new VocabError(403, "Chỉ học sinh mới ghi điểm.");
  const rowId = playRowId(user.id, body.playId);
  const findSaved = () =>
    queryOne<PlayRow>(
      "SELECT game, correct, total, max_combo, duration_ms, xp, created_at FROM vocab_plays WHERE id = ?",
      [rowId]
    );
  const saved = await findSaved();
  if (saved) return playReply(user.id, saved, { srs: EMPTY_SRS, note: "", beatAll: false });

  const game = String(body.game ?? "");
  if (!GAME_IDS.has(game)) throw new VocabError(400, "Trò chơi không hợp lệ.");
  const setId = typeof body.setId === "string" && body.setId ? body.setId : null;
  if (!setId && game !== "review") throw new VocabError(400, "Thiếu bộ từ.");
  const total = int(body.total, 0, game === "race" ? 150 : 300);
  const correct = int(body.correct, 0, total);
  const maxCombo = int(body.maxCombo, 0, correct);
  const durationMs = int(body.durationMs, 0, 3_600_000);
  if (total === 0) throw new VocabError(400, "Lượt chơi trống.");

  const now = new Date();
  const day = vnDay(now);
  const [readable, classId, repeats, today] = await Promise.all([
    readableSetIds(user.id),
    resolveClass(user, typeof body.classId === "string" ? body.classId : null),
    queryOne<{ n: number }>(
      `SELECT COUNT(*) AS n FROM vocab_plays WHERE student_id = ? AND game = ? AND day = ? AND ${
        setId ? "set_id = ?" : "set_id IS NULL"
      }`,
      setId ? [user.id, game, day, setId] : [user.id, game, day]
    ),
    queryOne<{ xp: number | null }>("SELECT SUM(xp) AS xp FROM vocab_plays WHERE student_id = ? AND day = ?", [
      user.id,
      day,
    ]),
  ]);
  if (setId && !readable.has(setId)) throw new VocabError(404, "Không tìm thấy bộ từ này.");

  const tooFast = isTooFast(game, total, durationMs);

  // Spaced repetition first: a play too fast to be real moves no word.
  const progress = tooFast
    ? { srs: EMPTY_SRS, writes: [] as Statement[] }
    : await progressWrites(user.id, readable, body.results, game, now);
  const { srs } = progress;

  // XP: recomputed here. Too fast to be real → 0; repeats of the same game on
  // the same set the same day earn less; a daily cap keeps the race fair.
  // Words answered right on their review day earn a bonus, so spacing pays
  // more than cramming (a word is only due once per interval).
  let xp = baseXp(game, correct, total, maxCombo) + Math.min(srs.onTime, 40) * ON_TIME_XP;
  if (tooFast) xp = 0;
  const n = Number(repeats?.n ?? 0);
  if (n >= 6) xp = Math.round(xp * 0.2);
  else if (n >= 3) xp = Math.round(xp * 0.5);
  const xpToday = Number(today?.xp ?? 0);
  xp = Math.max(0, Math.min(xp, DAILY_XP_CAP - xpToday));
  const note = tooFast ? "too_fast" : xpToday + xp >= DAILY_XP_CAP ? "daily_cap" : n >= 3 ? "repeat" : "";

  // Race: did I beat everyone on the track (classmates' best before this run)?
  let beatAll = false;
  if (game === "race" && setId && classId && !tooFast) {
    const best = await queryOne<{ best: number | null; n: number }>(
      `SELECT MAX(correct) AS best, COUNT(DISTINCT student_id) AS n FROM vocab_plays
       WHERE set_id = ? AND game = 'race' AND class_id = ? AND student_id <> ? AND ${REAL_PLAY}`,
      [setId, classId, user.id]
    );
    beatAll = Number(best?.n ?? 0) >= 1 && correct > Number(best?.best ?? 0);
  }

  try {
    await transaction([
      {
        sql: `INSERT INTO vocab_plays (id, student_id, class_id, set_id, game, correct, total, max_combo, duration_ms, xp, day, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        params: [rowId, user.id, classId, setId, game, correct, total, maxCombo, durationMs, xp, day, now.toISOString()],
      },
      ...progress.writes,
    ]);
  } catch (err) {
    // The same play arrived twice at once and the other copy was saved first.
    const other = await findSaved();
    if (!other) throw err;
    return playReply(user.id, other, { srs: EMPTY_SRS, note: "", beatAll: false });
  }
  const row: PlayRow = {
    game,
    correct,
    total,
    max_combo: maxCombo,
    duration_ms: durationMs,
    xp,
    created_at: now.toISOString(),
  };
  return playReply(user.id, row, { srs, note, beatAll });
}

/** Totals after a saved play, plus any badge it earned. */
async function playReply(
  studentId: string,
  play: PlayRow,
  extra: { srs: SrsSummary; note: string; beatAll: boolean }
) {
  const at = new Date(play.created_at);
  const day = vnDay(at);
  const total = Number(play.total);
  const correct = Number(play.correct);
  const maxCombo = Number(play.max_combo);
  const { game } = play;
  const [days, mastered, xpAll, games, today] = await Promise.all([
    playDays(studentId),
    masteredTotal(studentId),
    totalXp(studentId),
    queryAll<{ game: string }>(
      `SELECT DISTINCT game FROM vocab_plays WHERE student_id = ? AND game <> 'review' AND ${REAL_PLAY}`,
      [studentId]
    ),
    queryOne<{ n: number }>(
      `SELECT COUNT(*) AS n FROM vocab_plays WHERE student_id = ? AND day = ? AND ${REAL_PLAY}`,
      [studentId, day]
    ),
  ]);
  const streak = currentStreak(days, day);

  let newBadges: VocabBadgeDef[] = [];
  if (!isTooFast(game, total, Number(play.duration_ms))) {
    const hour = vnHour(at);
    const ids = ["first_flight"];
    if (maxCombo >= 10) ids.push("combo10");
    if (maxCombo >= 25) ids.push("combo25");
    if (game !== "flash" && total >= 10 && correct === total) ids.push("perfect");
    for (const d of [3, 7, 14, 30]) if (streak >= d) ids.push(`streak${d}`);
    for (const m of [25, 100, 300]) if (mastered >= m) ids.push(`master${m}`);
    if (hour >= 21) ids.push("night_owl");
    if (hour >= 4 && hour < 7) ids.push("early_bird");
    if (games.length >= 7) ids.push("all_games");
    if (extra.beatAll) ids.push("race_win");
    if (game === "race" && correct >= 25) ids.push("speed");
    if (xpAll >= 1000) ids.push("xp1000");
    if (xpAll >= 5000) ids.push("xp5000");
    if (Number(today?.n ?? 0) >= 10) ids.push("marathon");
    if (game === "review" && total >= 10) ids.push("reviewer");
    newBadges = await grant(studentId, ids);
  }
  return { xp: Number(play.xp), xpTotal: xpAll, streak, mastered, newBadges, ...extra };
}

/**
 * Leitner update for one play. `raw` is the list of answers ({itemId, ok}),
 * a word may appear several times (asked again after a mistake).
 *
 * - Any wrong answer: the word is forgotten → box 1, review tomorrow
 *   (a brand-new word answered only wrong stays new and due today).
 *   In the 60-second race a miss is often haste, so a known word stays put.
 * - All right and the word is due (or new): up one box, next review after
 *   LEITNER_DAYS of the new box, counted from midnight Vietnam time.
 *   A flash card is rated by the student, not tested: it can start a new word
 *   but a known word stays due until a real question is answered.
 * - All right but not due yet: early practice. Box and review day stay as
 *   they are, so playing the same set five times today is not five reviews.
 */
async function progressWrites(
  studentId: string,
  readable: Set<string>,
  raw: unknown,
  game: string,
  now: Date
): Promise<{ srs: SrsSummary; writes: Statement[] }> {
  const srs: SrsSummary = { ...EMPTY_SRS };
  const none = { srs, writes: [] as Statement[] };
  if (!Array.isArray(raw) || raw.length === 0) return none;
  const tally = new Map<string, { ok: number; bad: number }>();
  for (const r of raw.slice(0, 400)) {
    const rec = (r ?? {}) as Record<string, unknown>;
    if (typeof rec.itemId !== "string") continue;
    const t = tally.get(rec.itemId) ?? { ok: 0, bad: 0 };
    if (rec.ok === true) t.ok += 1;
    else t.bad += 1;
    tally.set(rec.itemId, t);
  }
  const ids = [...tally.keys()].slice(0, 200);
  if (ids.length === 0) return none;
  const items = await queryAll<{ id: string; set_id: string; box: number | null; due_at: string | null }>(
    `SELECT i.id, i.set_id, p.box, p.due_at FROM vocab_items i
     LEFT JOIN vocab_progress p ON p.item_id = i.id AND p.student_id = ?
     WHERE i.id IN (${marks(ids.length)})`,
    [studentId, ...ids]
  );
  const nowIso = now.toISOString();
  const rows: unknown[][] = [];
  for (const item of items) {
    if (!readable.has(item.set_id)) continue;
    const t = tally.get(item.id)!;
    const oldBox = Number(item.box ?? 0);
    const known = oldBox >= 1;
    let box = oldBox;
    let due = item.due_at ?? nowIso;
    if (t.bad > 0) {
      if (known && game === "race") {
        srs.slips += 1;
      } else {
        box = known || t.ok > 0 ? 1 : 0;
        due = vnDayStartIso(LEITNER_DAYS[box], now);
        if (box === 1) srs.lapsed += 1;
        else srs.stillNew += 1;
      }
    } else if (due > nowIso) {
      srs.early += 1;
    } else if (known && game === "flash") {
      srs.selfRated += 1;
    } else {
      srs.promoted += 1;
      if (known) srs.onTime += 1;
      box = Math.min(oldBox + 1, MAX_BOX);
      due = vnDayStartIso(LEITNER_DAYS[box], now);
    }
    if (due > nowIso && (!srs.nextDue || due < srs.nextDue)) srs.nextDue = due;
    rows.push([studentId, item.id, box, t.ok, t.bad, nowIso, due]);
  }
  if (rows.length === 0) return none;
  return {
    srs,
    writes: [
      {
        sql: `INSERT INTO vocab_progress (student_id, item_id, box, right_count, wrong_count, last_seen_at, due_at)
              VALUES ${rows.map(() => "(?, ?, ?, ?, ?, ?, ?)").join(", ")}
              ON CONFLICT (student_id, item_id) DO UPDATE SET
                box = excluded.box,
                right_count = vocab_progress.right_count + excluded.right_count,
                wrong_count = vocab_progress.wrong_count + excluded.wrong_count,
                last_seen_at = excluded.last_seen_at,
                due_at = excluded.due_at`,
        params: rows.flat(),
      },
    ],
  };
}

/**
 * One-time fix for the launch day (21/12/2026). Before spaced repetition was
 * enforced, every right answer moved a word up a box, so a student who played
 * a set many times that day could reach "Đã thuộc" in one sitting. Anything
 * learned that day goes back to box 1, due 22/12. Rows touched later are left
 * alone, and once applied the WHERE clause matches nothing, so running it on
 * every cold start is harmless. Safe to delete after January 2027.
 */
const LAUNCH_DAY_END = "2026-12-21T17:00:00.000Z"; // 22/12/2026 00:00 Vietnam time
export async function resetLaunchDayCramming(): Promise<number> {
  const { changes } = await execute(
    `UPDATE vocab_progress SET box = 1, due_at = ?
     WHERE last_seen_at < ? AND (box > 1 OR (box = 1 AND due_at <> ?))`,
    [LAUNCH_DAY_END, LAUNCH_DAY_END, LAUNCH_DAY_END]
  );
  if (changes > 0) console.log(`vocab: launch-day reset moved ${changes} words back to box 1`);
  return changes;
}

/* ------------------------------------------------------------------ */
/* Review: words due again (spaced repetition) across readable sets    */
/* ------------------------------------------------------------------ */

/** Words due now, plus other words of the same sets to build the wrong choices from. */
export async function reviewItems(studentId: string, limit = 20) {
  const none = { items: [] as VocabItem[], pool: [] as Array<{ id: string; term: string; meaning: string }> };
  const readable = [...(await readableSetIds(studentId))];
  if (readable.length === 0) return none;
  const rows = await queryAll<{
    id: string;
    set_id: string;
    term: string;
    meaning: string;
    ipa: string;
    pos: string;
    example: string;
    box: number;
    due_at: string;
  }>(
    `SELECT i.id, i.set_id, i.term, i.meaning, i.ipa, i.pos, i.example, p.box, p.due_at
     FROM vocab_progress p JOIN vocab_items i ON i.id = p.item_id
     WHERE p.student_id = ? AND p.due_at <= ? AND i.set_id IN (${marks(readable.length)})
     ORDER BY p.box ASC, p.due_at ASC LIMIT ?`,
    [studentId, new Date().toISOString(), ...readable, limit]
  );
  if (rows.length === 0) return none;
  const sets = [...new Set(rows.map((r) => r.set_id))];
  const ids = rows.map((r) => r.id);
  const pool = await queryAll<{ id: string; term: string; meaning: string }>(
    `SELECT id, term, meaning FROM vocab_items
     WHERE set_id IN (${marks(sets.length)}) AND id NOT IN (${marks(ids.length)})
     ORDER BY order_index LIMIT 60`,
    [...sets, ...ids]
  );
  const items = rows.map<VocabItem>(({ due_at, set_id: _set, ...r }) => ({ ...r, box: Number(r.box), due: due_at }));
  return { items, pool };
}

async function dueCount(studentId: string): Promise<number> {
  const readable = [...(await readableSetIds(studentId))];
  if (readable.length === 0) return 0;
  const row = await queryOne<{ n: number }>(
    `SELECT COUNT(*) AS n FROM vocab_progress p JOIN vocab_items i ON i.id = p.item_id
     WHERE p.student_id = ? AND p.due_at <= ? AND i.set_id IN (${marks(readable.length)})`,
    [studentId, new Date().toISOString(), ...readable]
  );
  return Number(row?.n ?? 0);
}

/* ------------------------------------------------------------------ */
/* Leaderboard                                                         */
/* ------------------------------------------------------------------ */

export type LeaderRange = "week" | "month" | "all";

function rangeFrom(range: LeaderRange, today = vnDay()): string {
  if (range === "week") return weekStart(today);
  if (range === "month") return monthStart(today);
  return "0000-00-00";
}

async function leaderRows(classId: string, from: string, to: string, meId: string): Promise<LeaderRow[]> {
  const rows = await queryAll<{
    id: string;
    name: string;
    avatar_color: string;
    xp: number | null;
    plays: number;
  }>(
    `SELECT u.id, u.name, u.avatar_color, SUM(p.xp) AS xp, COUNT(p.id) AS plays
     FROM class_enrollments e
     JOIN users u ON u.id = e.student_id
     LEFT JOIN vocab_plays p ON p.student_id = u.id AND p.class_id = e.class_id AND p.day >= ? AND p.day <= ?
     WHERE e.class_id = ? AND u.disabled = 0
       AND u.id NOT IN (SELECT student_id FROM vocab_hidden)
     GROUP BY u.id, u.name, u.avatar_color`,
    [from, to, classId]
  );
  const ids = rows.map((r) => r.id);
  const badgeCounts = new Map<string, number>();
  if (ids.length) {
    const b = await queryAll<{ student_id: string; n: number }>(
      `SELECT student_id, COUNT(*) AS n FROM vocab_badges WHERE student_id IN (${marks(ids.length)}) GROUP BY student_id`,
      ids
    );
    for (const r of b) badgeCounts.set(r.student_id, Number(r.n));
  }
  const sorted = rows
    .map((r) => ({ ...r, xp: Number(r.xp ?? 0), plays: Number(r.plays) }))
    .sort((a, b) => b.xp - a.xp || a.name.localeCompare(b.name, "vi"));
  let rank = 0;
  let lastXp = -1;
  return sorted.map((r, i) => {
    if (r.xp !== lastXp) {
      rank = i + 1;
      lastXp = r.xp;
    }
    return {
      rank,
      studentId: r.id,
      name: r.name,
      avatarColor: r.avatar_color || "#BFD7FF",
      xp: r.xp,
      plays: r.plays,
      badges: badgeCounts.get(r.id) ?? 0,
      isMe: r.id === meId,
    };
  });
}

/** Last week's winners get their badges the first time anyone opens the class after Monday. */
async function awardLastWeek(classId: string): Promise<void> {
  const thisWeek = weekStart(vnDay());
  const lastWeek = addDays(thisWeek, -7);
  const res = await execute(
    "INSERT INTO vocab_week_awards (class_id, week_start, created_at) VALUES (?, ?, ?) ON CONFLICT (class_id, week_start) DO NOTHING",
    [classId, lastWeek, new Date().toISOString()]
  );
  if (res.changes === 0) return;
  const rows = await leaderRows(classId, lastWeek, addDays(thisWeek, -1), "");
  for (const r of rows) {
    if (r.xp <= 0 || r.rank > 3) continue;
    await grant(r.studentId, r.rank === 1 ? ["week_top1", "week_top3"] : ["week_top3"]);
  }
}

export async function leaderboard(user: SessionUser, classWanted: string | null, range: LeaderRange) {
  const classId = await resolveClass(user, classWanted);
  if (!classId) return { classId: null, rows: [] as LeaderRow[], range };
  await awardLastWeek(classId);
  const rows = await leaderRows(classId, rangeFrom(range), "9999-12-31", user.id);
  return { classId, rows, range };
}

/* ------------------------------------------------------------------ */
/* Student home                                                        */
/* ------------------------------------------------------------------ */

export async function studentHome(user: SessionUser, classWanted: string | null) {
  const classes = await studentClasses(user.id);
  const classId = classes.find((c) => c.id === classWanted)?.id ?? classes[0]?.id ?? null;
  if (classId) await awardLastWeek(classId);

  const setsWhere = (where: string, order: string, params: unknown[]) =>
    queryAll<SetRow>(
      `SELECT s.*, u.name AS owner_name FROM vocab_sets s JOIN users u ON u.id = s.owner_id
       WHERE ${where} ORDER BY ${order} DESC`,
      params
    );
  const [classSets, sharedSets, mySets, days, xpAll, mastered, due, badges, week] = await Promise.all([
    classId ? setsWhere("s.class_id = ? AND s.kind = 'class'", "s.created_at", [classId]) : [],
    classId
      ? setsWhere("s.class_id = ? AND s.kind = 'personal' AND s.shared = 1 AND s.owner_id <> ?", "s.updated_at", [
          classId,
          user.id,
        ])
      : [],
    setsWhere("s.owner_id = ? AND s.kind = 'personal'", "s.updated_at", [user.id]),
    playDays(user.id),
    totalXp(user.id),
    masteredTotal(user.id),
    dueCount(user.id),
    badgesOf(user.id),
    classId ? leaderRows(classId, weekStart(vnDay()), "9999-12-31", user.id) : [],
  ]);
  const progress = await progressBySet(
    user.id,
    [...classSets, ...sharedSets, ...mySets].map((s) => s.id)
  );
  const sum = (r: SetRow) => toSummary(r, progress.get(r.id)?.mastered ?? 0, progress.get(r.id)?.due ?? 0);
  const me = week.find((r) => r.isMe);

  return {
    classes,
    classId,
    stats: {
      xpTotal: xpAll,
      xpWeek: me?.xp ?? 0,
      rankWeek: me && me.xp > 0 ? me.rank : null,
      classSize: week.length,
      streak: currentStreak(days),
      playedToday: days[0] === vnDay(),
      mastered,
      badges: badges.length,
      badgesTotal: VOCAB_BADGES.length,
      due,
    },
    classSets: classSets.map(sum),
    sharedSets: sharedSets.map(sum),
    mySets: mySets.map(sum),
  };
}

export async function studentBadges(user: SessionUser) {
  return { badges: await badgesOf(user.id) };
}

/* ------------------------------------------------------------------ */
/* Teacher overview of one class                                       */
/* ------------------------------------------------------------------ */

export async function teacherOverview(classId: string) {
  const cls = await queryOne<{ id: string; name: string }>("SELECT id, name FROM classes WHERE id = ?", [classId]);
  if (!cls) throw new VocabError(404, "Không tìm thấy lớp.");
  await awardLastWeek(classId);

  const sets = await queryAll<SetRow>(
    `SELECT s.*, u.name AS owner_name FROM vocab_sets s JOIN users u ON u.id = s.owner_id
     WHERE s.class_id = ? AND s.kind = 'class' ORDER BY s.created_at DESC`,
    [classId]
  );
  const students = await queryAll<{ id: string; name: string; avatar_color: string; hidden: number }>(
    `SELECT u.id, u.name, u.avatar_color,
            CASE WHEN h.student_id IS NULL THEN 0 ELSE 1 END AS hidden
     FROM class_enrollments e JOIN users u ON u.id = e.student_id
     LEFT JOIN vocab_hidden h ON h.student_id = u.id
     WHERE e.class_id = ? ORDER BY u.name`,
    [classId]
  );
  const ids = students.map((s) => s.id);
  const week = weekStart(vnDay());

  type Stat = { xpWeek: number; xpAll: number; plays: number; lastDay: string | null; mastered: number; badges: number };
  const stats = new Map<string, Stat>(ids.map((id) => [id, { xpWeek: 0, xpAll: 0, plays: 0, lastDay: null, mastered: 0, badges: 0 }]));
  if (ids.length) {
    const p = await queryAll<{ student_id: string; xp_all: number | null; xp_week: number | null; plays: number; last_day: string | null }>(
      `SELECT student_id, SUM(xp) AS xp_all,
              SUM(CASE WHEN day >= ? THEN xp ELSE 0 END) AS xp_week,
              COUNT(*) AS plays, MAX(day) AS last_day
       FROM vocab_plays WHERE class_id = ? GROUP BY student_id`,
      [week, classId]
    );
    for (const r of p) {
      const s = stats.get(r.student_id);
      if (!s) continue;
      s.xpAll = Number(r.xp_all ?? 0);
      s.xpWeek = Number(r.xp_week ?? 0);
      s.plays = Number(r.plays);
      s.lastDay = r.last_day;
    }
    const m = await queryAll<{ student_id: string; n: number }>(
      `SELECT student_id, COUNT(*) AS n FROM vocab_progress WHERE box >= ${MASTERED_BOX} AND student_id IN (${marks(ids.length)}) GROUP BY student_id`,
      ids
    );
    for (const r of m) if (stats.get(r.student_id)) stats.get(r.student_id)!.mastered = Number(r.n);
    const b = await queryAll<{ student_id: string; n: number }>(
      `SELECT student_id, COUNT(*) AS n FROM vocab_badges WHERE student_id IN (${marks(ids.length)}) GROUP BY student_id`,
      ids
    );
    for (const r of b) if (stats.get(r.student_id)) stats.get(r.student_id)!.badges = Number(r.n);
  }

  // How far the class got with each class set: average share of words mastered.
  const setIds = sets.map((s) => s.id);
  const setMastery = new Map<string, { learners: number; mastered: number }>();
  if (setIds.length && ids.length) {
    const rows = await queryAll<{ set_id: string; learners: number; mastered: number }>(
      `SELECT i.set_id, COUNT(DISTINCT p.student_id) AS learners,
              SUM(CASE WHEN p.box >= ${MASTERED_BOX} THEN 1 ELSE 0 END) AS mastered
       FROM vocab_progress p JOIN vocab_items i ON i.id = p.item_id
       WHERE i.set_id IN (${marks(setIds.length)}) AND p.student_id IN (${marks(ids.length)})
       GROUP BY i.set_id`,
      [...setIds, ...ids]
    );
    for (const r of rows) setMastery.set(r.set_id, { learners: Number(r.learners), mastered: Number(r.mastered ?? 0) });
  }

  const personal = ids.length
    ? await queryAll<SetRow>(
        `SELECT s.*, u.name AS owner_name FROM vocab_sets s JOIN users u ON u.id = s.owner_id
         WHERE s.kind = 'personal' AND s.owner_id IN (${marks(ids.length)}) ORDER BY s.updated_at DESC`,
        ids
      )
    : [];

  return {
    class: cls,
    sets: sets.map((s) => {
      const m = setMastery.get(s.id);
      const n = Number(s.item_count) || 0;
      return {
        ...toSummary(s),
        learners: m?.learners ?? 0,
        masteryPct: m && n && ids.length ? Math.round((m.mastered / (n * ids.length)) * 100) : 0,
      };
    }),
    students: students.map((s) => ({
      id: s.id,
      name: s.name,
      avatarColor: s.avatar_color,
      hidden: Number(s.hidden) === 1,
      ...stats.get(s.id)!,
    })),
    personalSets: personal.map((s) => toSummary(s)),
  };
}

export async function setHidden(studentId: string, hidden: boolean) {
  const user = await queryOne("SELECT id FROM users WHERE id = ? AND role = 'student'", [studentId]);
  if (!user) throw new VocabError(404, "Không tìm thấy học sinh.");
  if (hidden) {
    await execute(
      "INSERT INTO vocab_hidden (student_id, created_at) VALUES (?, ?) ON CONFLICT (student_id) DO NOTHING",
      [studentId, new Date().toISOString()]
    );
  } else {
    await execute("DELETE FROM vocab_hidden WHERE student_id = ?", [studentId]);
  }
  return { ok: true };
}
