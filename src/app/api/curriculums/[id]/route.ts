import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

const updateSchema = z.object({
  name: z.string().min(2).optional(),
  description: z.string().optional(),
  lessons: z
    .array(
      z.object({
        id: z.string().optional(),
        title: z.string().min(1),
        skill: z.enum(["speaking", "writing", "mixed"]).default("mixed"),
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
  ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  if (user.role !== "teacher") {
    return NextResponse.json({ error: "Không có quyền truy cập." }, { status: 403 });
  }

  const { id } = await context.params;
  const db = getDb();
  const curriculum = db
    .prepare("SELECT * FROM curriculums WHERE id = ? AND teacher_id = ?")
    .get(id, user.id);

  if (!curriculum) {
    return NextResponse.json({ error: "Không tìm thấy curriculum." }, { status: 404 });
  }

  const lessons = db
    .prepare(
      "SELECT * FROM curriculum_lessons WHERE curriculum_id = ? ORDER BY order_index ASC"
    )
    .all(id);

  const linkedClasses = db
    .prepare(
      "SELECT id, name, target_band, schedule_label FROM classes WHERE curriculum_id = ? AND teacher_id = ?"
    )
    .all(id, user.id);

  return NextResponse.json({ curriculum, lessons, linkedClasses });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  if (user.role !== "teacher") {
    return NextResponse.json({ error: "Không có quyền chỉnh sửa." }, { status: 403 });
  }

  const { id } = await context.params;
  const db = getDb();
  const existing = db
    .prepare("SELECT id FROM curriculums WHERE id = ? AND teacher_id = ?")
    .get(id, user.id);
  if (!existing) {
    return NextResponse.json({ error: "Không tìm thấy curriculum." }, { status: 404 });
  }

  const body = await req.json();
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu cập nhật không hợp lệ." }, { status: 400 });
  }

  const now = new Date().toISOString();
  if (parsed.data.name !== undefined || parsed.data.description !== undefined) {
    db.prepare(
      `UPDATE curriculums
       SET name = COALESCE(?, name),
           description = COALESCE(?, description),
           updated_at = ?
       WHERE id = ?`
    ).run(parsed.data.name ?? null, parsed.data.description ?? null, now, id);
  }

  if (parsed.data.lessons) {
    const linkedClasses = db
      .prepare("SELECT id FROM classes WHERE curriculum_id = ?")
      .all(id) as { id: string }[];

    const existingLessons = db
      .prepare("SELECT id FROM curriculum_lessons WHERE curriculum_id = ?")
      .all(id) as { id: string }[];
    const incomingIds = new Set(
      parsed.data.lessons.map((l) => l.id).filter(Boolean) as string[]
    );

    // Delete removed template lessons (class_lessons.curriculum_lesson_id becomes NULL, keeping recorded history!)
    for (const ex of existingLessons) {
      if (!incomingIds.has(ex.id)) {
        db.prepare("DELETE FROM curriculum_lessons WHERE id = ?").run(ex.id);
      }
    }

    parsed.data.lessons.forEach((l, idx) => {
      const order = idx + 1;
      if (l.id && existingLessons.some((e) => e.id === l.id)) {
        db.prepare(
          `UPDATE curriculum_lessons
           SET order_index = ?, title = ?, skill = ?, objectives = ?, homework_suggestion = ?, materials_url = ?, materials_label = ?, updated_at = ?
           WHERE id = ? AND curriculum_id = ?`
        ).run(
          order,
          l.title.trim(),
          l.skill,
          l.objectives.trim(),
          l.homeworkSuggestion.trim(),
          l.materialsUrl.trim(),
          l.materialsLabel.trim(),
          now,
          l.id,
          id
        );

        // Propagate template edits ONLY to untaught/unlocked class_lessons so recorded history stays untouched!
        db.prepare(
          `UPDATE class_lessons
           SET order_index = ?, title = ?, skill = ?, objectives = ?, homework_suggestion = ?, materials_url = ?, materials_label = ?, updated_at = ?
           WHERE curriculum_lesson_id = ? AND history_locked = 0`
        ).run(
          order,
          l.title.trim(),
          l.skill,
          l.objectives.trim(),
          l.homeworkSuggestion.trim(),
          l.materialsUrl.trim(),
          l.materialsLabel.trim(),
          now,
          l.id
        );
      } else {
        const newTplId = `cl-tpl-${crypto.randomUUID().slice(0, 8)}`;
        db.prepare(
          `INSERT INTO curriculum_lessons
           (id, curriculum_id, order_index, title, skill, objectives, homework_suggestion, materials_url, materials_label, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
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
          now
        );

        // Add newly appended template lesson to linked classes
        for (const cls of linkedClasses) {
          db.prepare(
            `INSERT INTO class_lessons
             (id, class_id, curriculum_lesson_id, order_index, title, skill, objectives, homework_suggestion, materials_url, materials_label,
              status, taught_date, teacher_private_note, review_needed_note, review_target_lesson_id, review_needs_scheduling, history_locked, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'not_taught', NULL, '', '', NULL, 0, 0, ?)`
          ).run(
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
            now
          );
        }
      }
    });
  }

  return NextResponse.json({ ok: true });
}
