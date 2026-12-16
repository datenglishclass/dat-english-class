import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getCurrentUser } from "@/lib/auth";
import { execute, queryAll, queryOne } from "@/lib/db";

const updateSchema = z.object({
  name: z.string().min(2).optional(),
  description: z.string().optional(),
  lessonsPerWeek: z.number().int().min(1).max(4).optional(),
  lessons: z
    .array(
      z.object({
        id: z.string().optional(),
        title: z.string().min(1),
        skill: z.enum(["speaking", "writing", "mixed", "reading", "listening"]).default("mixed"),
        objectives: z.string().default(""),
        homeworkSuggestion: z.string().default(""),
        materialsUrl: z.string().default(""),
        materialsLabel: z.string().default(""),
      })
    )
    .optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  if (user.role !== "teacher") {
    return NextResponse.json({ error: "Không có quyền truy cập." }, { status: 403 });
  }

  const { id } = await context.params;
  const curriculum = await queryOne(
    "SELECT * FROM curriculums WHERE id = ? AND EXISTS (SELECT 1 FROM users tu WHERE tu.id = ? AND tu.role = 'teacher' AND tu.disabled = 0)",
    [id, user.id]
  );

  if (!curriculum) {
    return NextResponse.json({ error: "Không tìm thấy curriculum." }, { status: 404 });
  }

  const lessons = await queryAll(
    "SELECT * FROM curriculum_lessons WHERE curriculum_id = ? ORDER BY order_index ASC",
    [id]
  );

  const linkedClasses = await queryAll(
    "SELECT id, name, target_band, schedule_label FROM classes WHERE (curriculum_id = ? OR rl_curriculum_id = ?) AND EXISTS (SELECT 1 FROM users tu WHERE tu.id = ? AND tu.role = 'teacher' AND tu.disabled = 0)",
    [id, id, user.id]
  );

  return NextResponse.json({ curriculum, lessons, linkedClasses });
}

/** Delete a curriculum. Refused while any class still follows it. */
export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Không có quyền xóa giáo trình." }, { status: 403 });
  }
  const { id } = await context.params;
  const classes = await queryAll<{ name: string }>(
    "SELECT name FROM classes WHERE curriculum_id = ? OR rl_curriculum_id = ? ORDER BY name",
    [id, id]
  );
  if (classes.length > 0) {
    return NextResponse.json(
      { error: `Giáo trình đang được dùng ở lớp: ${classes.map((c) => c.name).join(", ")}.` },
      { status: 409 }
    );
  }
  await execute("DELETE FROM curriculums WHERE id = ?", [id]);
  return NextResponse.json({ ok: true });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  if (user.role !== "teacher") {
    return NextResponse.json({ error: "Không có quyền chỉnh sửa." }, { status: 403 });
  }

  const { id } = await context.params;
  const existing = await queryOne(
    "SELECT id FROM curriculums WHERE id = ? AND EXISTS (SELECT 1 FROM users tu WHERE tu.id = ? AND tu.role = 'teacher' AND tu.disabled = 0)",
    [id, user.id]
  );
  if (!existing) {
    return NextResponse.json({ error: "Không tìm thấy curriculum." }, { status: 404 });
  }

  const body = await req.json();
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Dữ liệu cập nhật không hợp lệ." },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();
  if (parsed.data.name !== undefined || parsed.data.description !== undefined) {
    await execute(
      `UPDATE curriculums
       SET name = COALESCE(?, name),
           description = COALESCE(?, description),
           updated_at = ?
       WHERE id = ?`,
      [parsed.data.name ?? null, parsed.data.description ?? null, now, id]
    );
  }
  if (parsed.data.lessonsPerWeek !== undefined) {
    await execute("UPDATE curriculums SET lessons_per_week = ?, updated_at = ? WHERE id = ?", [
      parsed.data.lessonsPerWeek,
      now,
      id,
    ]);
  }

  if (parsed.data.lessons) {
    const linkedClasses = await queryAll<{ id: string; track: string }>(
      `SELECT id, CASE WHEN rl_curriculum_id = ? THEN 'rl' ELSE 'ws' END as track
       FROM classes WHERE curriculum_id = ? OR rl_curriculum_id = ?`,
      [id, id, id]
    );

    const existingLessons = await queryAll<{ id: string }>(
      "SELECT id FROM curriculum_lessons WHERE curriculum_id = ?",
      [id]
    );
    const incomingIds = new Set(
      parsed.data.lessons.map((l) => l.id).filter(Boolean) as string[]
    );

    for (const ex of existingLessons) {
      if (!incomingIds.has(ex.id)) {
        await execute("DELETE FROM curriculum_lessons WHERE id = ?", [ex.id]);
      }
    }

    for (let idx = 0; idx < parsed.data.lessons.length; idx++) {
      const l = parsed.data.lessons[idx];
      const order = idx + 1;
      if (l.id && existingLessons.some((e) => e.id === l.id)) {
        await execute(
          `UPDATE curriculum_lessons
           SET order_index = ?, title = ?, skill = ?, objectives = ?, homework_suggestion = ?, materials_url = ?, materials_label = ?, updated_at = ?
           WHERE id = ? AND curriculum_id = ?`,
          [
            order,
            l.title.trim(),
            l.skill,
            l.objectives.trim(),
            l.homeworkSuggestion.trim(),
            l.materialsUrl.trim(),
            l.materialsLabel.trim(),
            now,
            l.id,
            id,
          ]
        );

        await execute(
          `UPDATE class_lessons
           SET order_index = ?, title = ?, skill = ?, objectives = ?, homework_suggestion = ?, materials_url = ?, materials_label = ?, updated_at = ?
           WHERE curriculum_lesson_id = ? AND history_locked = 0`,
          [
            order,
            l.title.trim(),
            l.skill,
            l.objectives.trim(),
            l.homeworkSuggestion.trim(),
            l.materialsUrl.trim(),
            l.materialsLabel.trim(),
            now,
            l.id,
          ]
        );
      } else {
        const newTplId = `cl-tpl-${crypto.randomUUID().slice(0, 8)}`;
        await execute(
          `INSERT INTO curriculum_lessons
           (id, curriculum_id, order_index, title, skill, objectives, homework_suggestion, materials_url, materials_label, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            newTplId,
            id,
            order,
            l.title.trim(),
            l.skill,
            l.objectives.trim(),
            l.homeworkSuggestion.trim(),
            l.materialsUrl.trim(),
            l.materialsLabel.trim(),
            now,
            now,
          ]
        );

        for (const cls of linkedClasses) {
          await execute(
            `INSERT INTO class_lessons
             (id, class_id, curriculum_lesson_id, order_index, title, skill, objectives, homework_suggestion, materials_url, materials_label,
              status, taught_date, teacher_private_note, review_needed_note, review_target_lesson_id, review_needs_scheduling, history_locked, updated_at, track)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'not_taught', NULL, '', '', NULL, 0, 0, ?, ?)`,
            [
              `cl-${crypto.randomUUID().slice(0, 8)}`,
              cls.id,
              newTplId,
              order,
              l.title.trim(),
              l.skill,
              l.objectives.trim(),
              l.homeworkSuggestion.trim(),
              l.materialsUrl.trim(),
              l.materialsLabel.trim(),
              now,
              cls.track,
            ]
          );
        }
      }
    }
  }

  return NextResponse.json({ ok: true });
}
