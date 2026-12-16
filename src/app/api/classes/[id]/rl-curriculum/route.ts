import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { assertTeacherOwnsClass, getCurrentUser } from "@/lib/auth";
import { execute, queryAll, queryOne } from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };

async function guard(context: Ctx) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  const { id: classId } = await context.params;
  if (!user || user.role !== "teacher" || !(await assertTeacherOwnsClass(user.id, classId))) {
    return { error: NextResponse.json({ error: "Bạn không quản lý lớp này." }, { status: 403 }) };
  }
  return { classId };
}

/** Lessons of the current Reading/Listening track that already carry history. */
async function rlHistory(classId: string) {
  return queryOne<{ taught: number }>(
    `SELECT COUNT(*) as taught FROM class_lessons
     WHERE class_id = ? AND track = 'rl' AND status <> 'not_taught'`,
    [classId]
  );
}

/**
 * Attach (or swap) the Reading/Listening curriculum that runs alongside the class's main one.
 * Swapping is refused once a lesson of the old one has been marked taught, unless ?force=1.
 */
export async function POST(req: Request, context: Ctx) {
  const g = await guard(context);
  if ("error" in g) return g.error;
  const parsed = z.object({ curriculumId: z.string().min(1) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Chọn một giáo trình." }, { status: 400 });
  const cur = await queryOne<{ id: string; track: string }>(
    "SELECT id, track FROM curriculums WHERE id = ?",
    [parsed.data.curriculumId]
  );
  if (!cur) return NextResponse.json({ error: "Không tìm thấy giáo trình." }, { status: 404 });
  if (cur.track !== "rl") {
    return NextResponse.json({ error: "Đây là giáo trình Writing/Speaking, không gắn vào phần Reading/Listening được." }, { status: 400 });
  }
  const force = new URL(req.url).searchParams.get("force") === "1";
  const hist = await rlHistory(g.classId);
  if ((hist?.taught ?? 0) > 0 && !force) {
    return NextResponse.json(
      { error: `Giáo trình Reading/Listening hiện tại đã có ${hist!.taught} buổi đánh dấu dạy. Đổi sẽ xóa tiến độ đó.`, taught: hist!.taught },
      { status: 409 }
    );
  }
  const now = new Date().toISOString();
  await execute("DELETE FROM class_lessons WHERE class_id = ? AND track = 'rl'", [g.classId]);
  await execute("UPDATE classes SET rl_curriculum_id = ? WHERE id = ?", [cur.id, g.classId]);
  const tpl = await queryAll<{
    id: string;
    order_index: number;
    title: string;
    skill: string;
    objectives: string;
    homework_suggestion: string;
    materials_url: string;
    materials_label: string;
  }>("SELECT * FROM curriculum_lessons WHERE curriculum_id = ? ORDER BY order_index ASC", [cur.id]);
  for (const l of tpl) {
    await execute(
      `INSERT INTO class_lessons
       (id, class_id, curriculum_lesson_id, order_index, title, skill, objectives, homework_suggestion, materials_url, materials_label,
        status, taught_date, teacher_private_note, review_needed_note, review_target_lesson_id, review_needs_scheduling, history_locked, updated_at, track)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'not_taught', NULL, '', '', NULL, 0, 0, ?, 'rl')`,
      [
        `cl-${crypto.randomUUID().slice(0, 8)}`,
        g.classId,
        l.id,
        l.order_index,
        l.title,
        l.skill,
        l.objectives,
        l.homework_suggestion,
        l.materials_url,
        l.materials_label,
        now,
      ]
    );
  }
  return NextResponse.json({ ok: true, lessons: tpl.length });
}

/** Detach the Reading/Listening curriculum (homework given stays, it just loses its lesson tag). */
export async function DELETE(req: Request, context: Ctx) {
  const g = await guard(context);
  if ("error" in g) return g.error;
  const force = new URL(req.url).searchParams.get("force") === "1";
  const hist = await rlHistory(g.classId);
  if ((hist?.taught ?? 0) > 0 && !force) {
    return NextResponse.json(
      { error: `Đã có ${hist!.taught} buổi đánh dấu dạy. Gỡ sẽ xóa tiến độ đó.`, taught: hist!.taught },
      { status: 409 }
    );
  }
  await execute("DELETE FROM class_lessons WHERE class_id = ? AND track = 'rl'", [g.classId]);
  await execute("UPDATE classes SET rl_curriculum_id = NULL WHERE id = ?", [g.classId]);
  return NextResponse.json({ ok: true });
}
