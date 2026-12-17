import { queryAll, queryOne } from "@/lib/db";
import { ieltsResults, listIeltsTests, skillOfTest, type IeltsAttempt } from "@/lib/ielts-bridge";

/**
 * "Mạnh/yếu" tab: strengths and weaknesses per question type, from every Reading/Listening
 * attempt the students made on IELTS DAT English (weekly short tasks and full tests alike,
 * practice mode included: it is still the student's own answers).
 */

export const TYPE_LABEL: Record<string, string> = {
  tfng: "True / False / Not Given",
  ynng: "Yes / No / Not Given",
  mcq: "Trắc nghiệm (1 đáp án)",
  multi: "Chọn nhiều đáp án",
  headings: "Nối tiêu đề",
  para: "Nối đoạn",
  features: "Nối đặc điểm / thông tin",
  endings: "Nối câu",
  box: "Điền từ (có hộp)",
  gap: "Điền từ (form / note / câu)",
  table: "Điền bảng",
  short: "Trả lời ngắn",
  diagram: "Điền hình",
  map: "Nối bản đồ",
};

type Skill = "listening" | "reading";
type Tally = { got: number; total: number };
const pct = (t: Tally | undefined) => (t && t.total ? Math.round((t.got / t.total) * 100) : null);
const add = (m: Record<string, Tally>, k: string, t: Tally) => {
  const x = (m[k] ||= { got: 0, total: 0 });
  x.got += t.got;
  x.total += t.total;
};

export type StrengthType = {
  key: string;
  label: string;
  skill: Skill;
  got: number;
  total: number;
  pct: number;
  weakStudents: number;
};
export type StrengthStudent = {
  id: string;
  name: string;
  listening: number | null;
  reading: number | null;
  readingDrop: boolean;
  listeningDrop: boolean;
  weakest: { key: string; label: string; skill: Skill; pct: number } | null;
  writing: string | null;
  speaking: string | null;
  attempts: number;
};
export type AttentionItem = { studentId: string; name: string; reason: string; action: "message" | "assign" | "profile" };
export type StrengthsResponse = {
  linked: boolean;
  weeks: number;
  hasTypeData: boolean;
  latest: { title: string; done: number; total: number } | null;
  skills: Record<Skill, { now: number | null; prev: number | null; questions: number }>;
  types: StrengthType[];
  students: StrengthStudent[];
  attention: AttentionItem[];
  bridgeError?: string;
};

// Weak = under this share right, with enough questions to mean something
const WEAK_PCT = 50;
const MIN_TYPE_Q = 6;
const MIN_SKILL_Q = 10;
const DROP_PTS = 15;

function roundBand(v: number): string {
  return (Math.round(v * 2) / 2).toFixed(1);
}

export async function classStrengths(classId: string, weeks: number): Promise<StrengthsResponse> {
  const cls = await queryOne<{ ielts_class_code: string }>("SELECT ielts_class_code FROM classes WHERE id = ?", [classId]);
  const students = await queryAll<{ id: string; name: string }>(
    `SELECT u.id, u.name FROM class_enrollments ce JOIN users u ON u.id = ce.student_id
     WHERE ce.class_id = ? ORDER BY u.name ASC`,
    [classId]
  );
  const empty: StrengthsResponse = {
    linked: Boolean(cls?.ielts_class_code),
    weeks,
    hasTypeData: false,
    latest: null,
    skills: { listening: { now: null, prev: null, questions: 0 }, reading: { now: null, prev: null, questions: 0 } },
    types: [],
    students: [],
    attention: [],
  };

  /* --- Writing / Speaking: band of the latest sent feedback (mean of the criteria, IELTS rounding) --- */
  const fb = await queryAll<{ student_id: string; skill: string; criteria_scores_json: string | null; sent_at: string }>(
    `SELECT sa.student_id, a.skill, f.criteria_scores_json, f.sent_at
     FROM feedbacks f
     JOIN student_assignments sa ON sa.id = f.student_assignment_id
     JOIN assignments a ON a.id = sa.assignment_id
     WHERE sa.class_id = ? AND f.status = 'sent' AND f.criteria_scores_json IS NOT NULL
       AND a.skill IN ('writing', 'speaking')
     ORDER BY f.sent_at DESC`,
    [classId]
  );
  const bands = new Map<string, string>();
  for (const f of fb) {
    const key = `${f.student_id}|${f.skill}`;
    if (bands.has(key)) continue;
    try {
      const vals = Object.values(JSON.parse(f.criteria_scores_json || "{}") as Record<string, unknown>).filter(
        (v): v is number => typeof v === "number" && v >= 0 && v <= 9
      );
      if (vals.length) bands.set(key, roundBand(vals.reduce((a, b) => a + b, 0) / vals.length));
    } catch {
      /* a broken row must not hide the others */
    }
  }

  /* --- Reading/Listening homework given in this app: who skipped --- */
  const hw = await queryAll<{ id: string; title: string; created_at: string; due_date: string | null; student_id: string; status: string }>(
    `SELECT a.id, a.title, a.created_at, a.due_date, sa.student_id, sa.status
     FROM assignments a JOIN student_assignments sa ON sa.assignment_id = a.id
     WHERE a.class_id = ? AND a.skill IN ('reading', 'listening') AND a.student_id IS NULL
     ORDER BY a.created_at DESC`,
    [classId]
  );
  const hwOrder: string[] = [];
  const hwInfo = new Map<string, { title: string; due: number; rows: Map<string, string> }>();
  for (const r of hw) {
    if (!hwInfo.has(r.id)) {
      hwOrder.push(r.id);
      const due = r.due_date ? Date.parse(r.due_date) + 86_400_000 : Date.parse(r.created_at) + 7 * 86_400_000;
      hwInfo.set(r.id, { title: r.title, due, rows: new Map() });
    }
    hwInfo.get(r.id)!.rows.set(r.student_id, r.status);
  }
  const latestId = hwOrder[0];
  const latest = latestId
    ? {
        title: hwInfo.get(latestId)!.title,
        done: [...hwInfo.get(latestId)!.rows.values()].filter((s) => s === "completed").length,
        total: hwInfo.get(latestId)!.rows.size,
      }
    : null;
  const pastDue = hwOrder.filter((id) => hwInfo.get(id)!.due < Date.now()).slice(0, 2);

  const out: StrengthsResponse = { ...empty, latest };
  const attention: AttentionItem[] = [];
  const flagged = new Set<string>();
  const flag = (item: AttentionItem) => {
    if (flagged.has(item.studentId)) return;
    flagged.add(item.studentId);
    attention.push(item);
  };
  if (pastDue.length === 2) {
    for (const s of students) {
      const missed = pastDue.filter((id) => {
        const st = hwInfo.get(id)!.rows.get(s.id);
        return st !== undefined && st !== "completed";
      });
      if (missed.length === 2) flag({ studentId: s.id, name: s.name, reason: "Bỏ 2 bài Reading/Listening gần nhất", action: "message" });
    }
  }

  /* --- attempts from IELTS DAT English --- */
  let attemptsBy = new Map<string, IeltsAttempt[]>();
  const testSkill = new Map<string, Skill>();
  if (cls?.ielts_class_code && students.length) {
    try {
      const [res, tests] = await Promise.all([
        ieltsResults(cls.ielts_class_code, students.map((s) => s.id)),
        listIeltsTests(cls.ielts_class_code),
      ]);
      attemptsBy = new Map(res.map((r) => [r.datUid, r.attempts || []]));
      for (const t of tests) testSkill.set(t.id, skillOfTest(t));
    } catch (e) {
      out.bridgeError = e instanceof Error ? e.message : "Không lấy được kết quả từ IELTS DAT English.";
    }
  }

  const now = Date.now();
  const span = weeks * 7 * 86_400_000;
  const from = now - span;
  const prevFrom = from - span;

  const classTypes: Record<string, Tally> = {}; // "skill|type"
  const classSkill: Record<Skill, Tally> = { listening: { got: 0, total: 0 }, reading: { got: 0, total: 0 } };
  const prevSkill: Record<Skill, Tally> = { listening: { got: 0, total: 0 }, reading: { got: 0, total: 0 } };
  const weakCount: Record<string, number> = {};

  for (const s of students) {
    const mine: Record<string, Tally> = {};
    const skillNow: Record<Skill, Tally> = { listening: { got: 0, total: 0 }, reading: { got: 0, total: 0 } };
    const skillPrev: Record<Skill, Tally> = { listening: { got: 0, total: 0 }, reading: { got: 0, total: 0 } };
    let n = 0;
    for (const a of attemptsBy.get(s.id) || []) {
      if (typeof a.submittedAt !== "number" || a.submittedAt < prevFrom) continue;
      const skill = testSkill.get(a.testId) || "reading";
      const t: Tally = { got: Number(a.score) || 0, total: Number(a.total) || 0 };
      if (!t.total) continue;
      if (a.submittedAt < from) {
        add(skillPrev, skill, t);
        add(prevSkill, skill, t);
        continue;
      }
      n += 1;
      add(skillNow, skill, t);
      add(classSkill, skill, t);
      for (const [k, v] of Object.entries(a.byType || {})) {
        if (!v || !v.total) continue;
        add(mine, `${skill}|${k}`, { got: Number(v.got) || 0, total: Number(v.total) || 0 });
        add(classTypes, `${skill}|${k}`, { got: Number(v.got) || 0, total: Number(v.total) || 0 });
      }
    }
    let weakest: StrengthStudent["weakest"] = null;
    for (const [k, t] of Object.entries(mine)) {
      const p = pct(t)!;
      const [skill, type] = k.split("|") as [Skill, string];
      if (t.total >= 3 && (!weakest || p < weakest.pct)) weakest = { key: type, label: TYPE_LABEL[type] || type, skill, pct: p };
      if (t.total >= MIN_TYPE_Q && p < WEAK_PCT) {
        weakCount[k] = (weakCount[k] || 0) + 1;
        flag({ studentId: s.id, name: s.name, reason: `${TYPE_LABEL[type] || type}: ${t.got}/${t.total} câu đúng trong ${weeks} tuần`, action: "assign" });
      }
    }
    const drop = (sk: Skill) => {
      const a = skillNow[sk], b = skillPrev[sk];
      if (a.total < MIN_SKILL_Q || b.total < MIN_SKILL_Q) return false;
      return pct(b)! - pct(a)! >= DROP_PTS;
    };
    for (const sk of ["reading", "listening"] as Skill[]) {
      if (drop(sk)) {
        flag({
          studentId: s.id,
          name: s.name,
          reason: `${sk === "reading" ? "Reading" : "Listening"} tụt từ ${pct(skillPrev[sk])}% xuống ${pct(skillNow[sk])}%`,
          action: "profile",
        });
      }
    }
    out.students.push({
      id: s.id,
      name: s.name,
      listening: pct(skillNow.listening),
      reading: pct(skillNow.reading),
      listeningDrop: drop("listening"),
      readingDrop: drop("reading"),
      weakest,
      writing: bands.get(`${s.id}|writing`) ?? null,
      speaking: bands.get(`${s.id}|speaking`) ?? null,
      attempts: n,
    });
  }

  out.types = Object.entries(classTypes)
    .map(([k, t]) => {
      const [skill, key] = k.split("|") as [Skill, string];
      return { key, label: TYPE_LABEL[key] || key, skill, got: t.got, total: t.total, pct: pct(t)!, weakStudents: weakCount[k] || 0 };
    })
    .sort((a, b) => a.pct - b.pct || b.total - a.total);
  out.hasTypeData = out.types.length > 0;
  for (const sk of ["listening", "reading"] as Skill[]) {
    out.skills[sk] = { now: pct(classSkill[sk]), prev: prevSkill[sk].total >= MIN_SKILL_Q ? pct(prevSkill[sk]) : null, questions: classSkill[sk].total };
  }
  out.attention = attention;
  return out;
}
