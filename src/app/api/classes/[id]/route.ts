import { NextResponse } from "next/server";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { assertTeacherOwnsClass, getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  if (user.role !== "teacher") {
    return NextResponse.json({ error: "Chỉ giáo viên mới được xem trang quản lý lớp." }, { status: 403 });
  }

  const { id } = await context.params;
  if (!assertTeacherOwnsClass(user.id, id)) {
    return NextResponse.json({ error: "Không tìm thấy lớp học hoặc bạn không có quyền truy cập." }, { status: 403 });
  }

  const db = getDb();
  const classInfo = db
    .prepare(
      `SELECT c.*, cur.name as curriculum_name, cur.is_demo as curriculum_is_demo
       FROM classes c
       LEFT JOIN curriculums cur ON cur.id = c.curriculum_id
       WHERE c.id = ?`
    )
    .get(id);

  const lessons = db
    .prepare(
      `SELECT cl.*, target.title as review_target_lesson_title, target.order_index as review_target_order_index
       FROM class_lessons cl
       LEFT JOIN class_lessons target ON target.id = cl.review_target_lesson_id
       WHERE cl.class_id = ?
       ORDER BY cl.order_index ASC`
    )
    .all(id) as Array<Record<string, unknown>>;

  const lastTaughtLesson =
    db
      .prepare(
        `SELECT * FROM class_lessons
         WHERE class_id = ? AND status IN ('taught', 'partially_taught')
         ORDER BY COALESCE(taught_date, '') DESC, order_index DESC
         LIMIT 1`
      )
      .get(id) ?? null;

  const nextLesson =
    db
      .prepare(
        `SELECT * FROM class_lessons
         WHERE class_id = ? AND status IN ('partially_taught', 'not_taught')
         ORDER BY CASE WHEN status = 'partially_taught' THEN 0 ELSE 1 END, order_index ASC
         LIMIT 1`
      )
      .get(id) ?? null;

  const reviewItems = lessons.filter(
    (l) =>
      (typeof l.review_needed_note === "string" &&
        l.review_needed_note.trim().length > 0) ||
      Boolean(l.review_needs_scheduling)
  );

  const students = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.avatar_color, ce.target_band, ce.joined_at,
              (SELECT COUNT(*) FROM student_assignments sa WHERE sa.class_id = ce.class_id AND sa.student_id = u.id AND sa.status = 'pending_feedback') as pending_feedback_count,
              (SELECT COUNT(*) FROM student_assignments sa WHERE sa.class_id = ce.class_id AND sa.student_id = u.id AND sa.status = 'pending_recheck') as pending_recheck_count,
              (SELECT COUNT(*) FROM student_assignments sa WHERE sa.class_id = ce.class_id AND sa.student_id = u.id AND sa.status = 'revision_requested') as revision_requested_count,
              (SELECT COUNT(*) FROM student_assignments sa WHERE sa.class_id = ce.class_id AND sa.student_id = u.id AND sa.status = 'completed') as completed_count
       FROM class_enrollments ce
       JOIN users u ON u.id = ce.student_id
       WHERE ce.class_id = ?
       ORDER BY u.name ASC`
    )
    .all(id);

  const assignments = db
    .prepare(
      `SELECT a.*, cl.title as lesson_title, u.name as single_student_name
       FROM assignments a
       LEFT JOIN class_lessons cl ON cl.id = a.class_lesson_id
       LEFT JOIN users u ON u.id = a.student_id
       WHERE a.class_id = ?
       ORDER BY a.created_at DESC`
    )
    .all(id);

  const trackingRows = db
    .prepare(
      `SELECT sa.id as student_assignment_id, sa.assignment_id, sa.student_id, sa.status, sa.updated_at,
              u.name as student_name, u.avatar_color as student_avatar_color,
              a.title as assignment_title, a.skill, a.part_or_task, a.due_date, a.student_id as individual_student_id,
              (SELECT COUNT(*) FROM submission_versions sv WHERE sv.student_assignment_id = sa.id) as version_count,
              (SELECT f.status FROM feedbacks f WHERE f.student_assignment_id = sa.id ORDER BY f.updated_at DESC LIMIT 1) as latest_feedback_status
       FROM student_assignments sa
       JOIN users u ON u.id = sa.student_id
       JOIN assignments a ON a.id = sa.assignment_id
       WHERE sa.class_id = ?
       ORDER BY a.created_at DESC, u.name ASC`
    )
    .all(id) as Array<Record<string, unknown>>;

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
    students,
    assignments,
    trackingRows,
  });
}
