import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { assertTeacherOwnsClass, getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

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
  ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Không có quyền cập nhật." }, { status: 403 });
  }

  const { id: classId, lessonId } = await context.params;
  if (!assertTeacherOwnsClass(user.id, classId)) {
    return NextResponse.json({ error: "Bạn không quản lý lớp này." }, { status: 403 });
  }

  const body = await req.json();
  const parsed = patchLessonSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu buổi học không hợp lệ." }, { status: 400 });
  }

  const db = getDb();
  const existing = db
    .prepare("SELECT id, history_locked FROM class_lessons WHERE id = ? AND class_id = ?")
    .get(lessonId, classId) as { id: string; history_locked: number } | undefined;

  if (!existing) {
    return NextResponse.json({ error: "Không tìm thấy buổi học trong lớp." }, { status: 404 });
  }

  const now = new Date().toISOString();
  // Lock history snapshot once lesson is recorded as taught or partially taught
  const lockHistory =
    existing.history_locked === 1 || parsed.data.status !== "not_taught" ? 1 : 0;

  const targetLessonId = parsed.data.reviewNeedsScheduling
    ? null
    : parsed.data.reviewTargetLessonId || null;

  db.prepare(
    `UPDATE class_lessons
     SET status = ?,
         taught_date = ?,
         teacher_private_note = ?,
         review_needed_note = ?,
         review_target_lesson_id = ?,
         review_needs_scheduling = ?,
         history_locked = ?,
         updated_at = ?
     WHERE id = ? AND class_id = ?`
  ).run(
    parsed.data.status,
    parsed.data.taughtDate || (parsed.data.status !== "not_taught" ? now.slice(0, 10) : null),
    parsed.data.teacherPrivateNote,
    parsed.data.reviewNeededNote,
    targetLessonId,
    parsed.data.reviewNeedsScheduling ? 1 : 0,
    lockHistory,
    now,
    lessonId,
    classId
  );

  const updated = db
    .prepare("SELECT * FROM class_lessons WHERE id = ?")
    .get(lessonId);

  return NextResponse.json({ lesson: updated });
}
