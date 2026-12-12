import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { assertTeacherOwnsClass, getCurrentUser } from "@/lib/auth";
import { execute, queryOne } from "@/lib/db";

const patchLessonSchema = z.object({
  status: z.enum(["not_taught", "partially_taught", "taught"]),
  taughtDate: z.string().nullable().optional(),
  teacherPrivateNote: z.string().default(""),
  reviewNeededNote: z.string().default(""),
  reviewTargetLessonId: z.string().nullable().optional(),
  reviewNeedsScheduling: z.boolean().default(false),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string; lessonId: string }> }
) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Không có quyền cập nhật." }, { status: 403 });
  }

  const { id: classId, lessonId } = await context.params;
  if (!(await assertTeacherOwnsClass(user.id, classId))) {
    return NextResponse.json({ error: "Bạn không quản lý lớp này." }, { status: 403 });
  }

  const body = await req.json();
  const parsed = patchLessonSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Dữ liệu buổi học không hợp lệ." },
      { status: 400 }
    );
  }

  const existing = await queryOne<{ id: string; status: string; history_locked: number }>(
    "SELECT id, status, history_locked FROM class_lessons WHERE id = ? AND class_id = ?",
    [lessonId, classId]
  );

  if (!existing) {
    return NextResponse.json(
      { error: "Không tìm thấy buổi học trong lớp." },
      { status: 404 }
    );
  }

  const now = new Date().toISOString();
  const lockHistory =
    existing.history_locked === 1 || parsed.data.status !== "not_taught" ? 1 : 0;

  const targetLessonId = parsed.data.reviewNeedsScheduling
    ? null
    : parsed.data.reviewTargetLessonId || null;

  await execute(
    `UPDATE class_lessons
     SET status = ?,
         taught_date = ?,
         teacher_private_note = ?,
         review_needed_note = ?,
         review_target_lesson_id = ?,
         review_needs_scheduling = ?,
         history_locked = ?,
         updated_at = ?
     WHERE id = ? AND class_id = ?`,
    [
      parsed.data.status,
      parsed.data.taughtDate ||
        // Lessons marked in bulk have no known date; editing their notes must not invent one.
        (parsed.data.status !== "not_taught" && existing.status === "not_taught"
          ? now.slice(0, 10)
          : null),
      parsed.data.teacherPrivateNote,
      parsed.data.reviewNeededNote,
      targetLessonId,
      parsed.data.reviewNeedsScheduling ? 1 : 0,
      lockHistory,
      now,
      lessonId,
      classId,
    ]
  );

  const updated = await queryOne("SELECT * FROM class_lessons WHERE id = ?", [
    lessonId,
  ]);

  return NextResponse.json({ lesson: updated });
}
