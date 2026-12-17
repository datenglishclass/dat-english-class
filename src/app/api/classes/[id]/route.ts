import { NextResponse } from "next/server";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { assertTeacherOwnsClass, getCurrentUser } from "@/lib/auth";
import { execute, queryAll, queryOne } from "@/lib/db";
import { deletePrivateFiles } from "@/lib/storage";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  if (user.role !== "teacher") {
    return NextResponse.json(
      { error: "Chỉ giáo viên mới được xem trang quản lý lớp." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  if (!(await assertTeacherOwnsClass(user.id, id))) {
    return NextResponse.json(
      { error: "Không tìm thấy lớp học hoặc bạn không có quyền truy cập." },
      { status: 403 }
    );
  }

  const classInfo = await queryOne(
    `SELECT c.*, cur.name as curriculum_name, cur.is_demo as curriculum_is_demo,
            rl.name as rl_curriculum_name, rl.lessons_per_week as rl_lessons_per_week
     FROM classes c
     LEFT JOIN curriculums cur ON cur.id = c.curriculum_id
     LEFT JOIN curriculums rl ON rl.id = c.rl_curriculum_id
     WHERE c.id = ?`,
    [id]
  );

  const allLessons = await queryAll<Record<string, unknown>>(
    `SELECT cl.*, target.title as review_target_lesson_title, target.order_index as review_target_order_index
     FROM class_lessons cl
     LEFT JOIN class_lessons target ON target.id = cl.review_target_lesson_id
     WHERE cl.class_id = ?
     ORDER BY cl.order_index ASC`,
    [id]
  );
  // 'ws' = main Writing/Speaking curriculum, 'rl' = Reading/Listening running alongside
  const lessons = allLessons.filter((l) => l.track !== "rl");
  const rlLessons = allLessons.filter((l) => l.track === "rl");

  const lastTaughtLesson =
    (await queryOne(
      `SELECT * FROM class_lessons
       WHERE class_id = ? AND track = 'ws' AND status IN ('taught', 'partially_taught')
       ORDER BY order_index DESC
       LIMIT 1`,
      [id]
    )) ?? null;

  const nextLesson =
    (await queryOne(
      `SELECT * FROM class_lessons
       WHERE class_id = ? AND track = 'ws' AND status IN ('partially_taught', 'not_taught')
       ORDER BY CASE WHEN status = 'partially_taught' THEN 0 ELSE 1 END, order_index ASC
       LIMIT 1`,
      [id]
    )) ?? null;

  const reviewItems = allLessons.filter(
    (l) =>
      (typeof l.review_needed_note === "string" &&
        l.review_needed_note.trim().length > 0) ||
      Boolean(l.review_needs_scheduling)
  );

  const students = await queryAll(
    `SELECT u.id, u.name, u.email, u.avatar_color, ce.target_band, ce.joined_at,
            (SELECT COUNT(*) FROM student_assignments sa WHERE sa.class_id = ce.class_id AND sa.student_id = u.id AND sa.status = 'pending_feedback') as pending_feedback_count,
            (SELECT COUNT(*) FROM student_assignments sa WHERE sa.class_id = ce.class_id AND sa.student_id = u.id AND sa.status = 'pending_recheck') as pending_recheck_count,
            (SELECT COUNT(*) FROM student_assignments sa WHERE sa.class_id = ce.class_id AND sa.student_id = u.id AND sa.status = 'revision_requested') as revision_requested_count,
            (SELECT COUNT(*) FROM student_assignments sa WHERE sa.class_id = ce.class_id AND sa.student_id = u.id AND sa.status = 'completed') as completed_count
     FROM class_enrollments ce
     JOIN users u ON u.id = ce.student_id
     WHERE ce.class_id = ?
     ORDER BY u.name ASC`,
    [id]
  );

  const assignments = await queryAll(
    `SELECT a.*, cl.title as lesson_title, u.name as single_student_name
     FROM assignments a
     LEFT JOIN class_lessons cl ON cl.id = a.class_lesson_id
     LEFT JOIN users u ON u.id = a.student_id
     WHERE a.class_id = ?
     ORDER BY a.created_at DESC`,
    [id]
  );

  const trackingRows = await queryAll<Record<string, unknown>>(
    `SELECT sa.id as student_assignment_id, sa.assignment_id, sa.student_id, sa.status, sa.updated_at,
            u.name as student_name, u.avatar_color as student_avatar_color,
            a.title as assignment_title, a.skill, a.part_or_task, a.due_date, a.student_id as individual_student_id, a.ielts_test_id,
            sa.score, sa.score_total, sa.score_band, sa.scored_at,
            (SELECT COUNT(*) FROM submission_versions sv WHERE sv.student_assignment_id = sa.id) as version_count,
            (SELECT f.status FROM feedbacks f WHERE f.student_assignment_id = sa.id ORDER BY f.updated_at DESC LIMIT 1) as latest_feedback_status
     FROM student_assignments sa
     JOIN users u ON u.id = sa.student_id
     JOIN assignments a ON a.id = sa.assignment_id
     WHERE sa.class_id = ?
     ORDER BY a.created_at DESC, u.name ASC`,
    [id]
  );

  const actionItems = trackingRows.filter(
    (r) => r.status === "pending_feedback" || r.status === "pending_recheck"
  );

  return NextResponse.json({
    classInfo,
    lastTaughtLesson,
    nextLesson,
    reviewItems,
    actionItems,
    lessons,
    rlLessons,
    students,
    assignments,
    trackingRows,
  });
}

/** Teacher deletes a whole class: lessons, homework, submissions, feedback and files. */
export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  const { id: classId } = await context.params;
  if (
    !user ||
    user.role !== "teacher" ||
    !(await assertTeacherOwnsClass(user.id, classId))
  ) {
    return NextResponse.json({ error: "Bạn không có quyền xóa lớp này." }, { status: 403 });
  }
  const files = await queryAll<{ storage_key: string }>(
    `SELECT storage_key FROM private_files WHERE class_id = ?
     UNION ALL SELECT storage_key FROM message_files WHERE class_id = ?`,
    [classId, classId]
  );
  await execute("DELETE FROM classes WHERE id = ?", [classId]);
  await deletePrivateFiles(files.map((f) => f.storage_key)).catch(() => {});
  return NextResponse.json({ ok: true, deletedFiles: files.length });
}
