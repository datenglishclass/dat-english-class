import { NextResponse } from "next/server";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getCurrentUser } from "@/lib/auth";
import { queryAll } from "@/lib/db";

interface RawAssignment {
  id: string;
  class_id: string;
  class_name: string;
  class_lesson_id: string | null;
  lesson_order_index: number | null;
  lesson_title: string | null;
  lessons_per_week: number | null;
  title: string;
  skill: string;
  part_or_task: string;
  due_date: string | null;
  created_at: string;
  ielts_test_id: string;
}

interface RawStudentRow {
  student_assignment_id: string;
  assignment_id: string;
  student_id: string;
  student_name: string;
  student_avatar_color: string;
  status: string;
  updated_at: string;
  version_count: number;
}

export async function GET() {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  if (user.role !== "teacher") {
    return NextResponse.json(
      { error: "Chỉ giáo viên được xem trang này." },
      { status: 403 }
    );
  }

  const classes = await queryAll<{
    id: string;
    name: string;
    target_band: string | null;
  }>(
    "SELECT id, name, target_band FROM classes WHERE EXISTS (SELECT 1 FROM users tu WHERE tu.id = ? AND tu.role = 'teacher' AND tu.disabled = 0) ORDER BY created_at DESC",
    [user.id]
  );

  const assignments = await queryAll<RawAssignment>(
    `SELECT a.id, a.class_id, c.name as class_name, a.class_lesson_id,
            cl.order_index as lesson_order_index, cl.title as lesson_title,
            CASE WHEN cl.track = 'rl' THEN COALESCE(rl.lessons_per_week, 2) ELSE 2 END as lessons_per_week,
            a.title, a.skill, a.part_or_task, a.due_date, a.created_at, a.ielts_test_id
     FROM assignments a
     JOIN classes c ON c.id = a.class_id
     LEFT JOIN class_lessons cl ON cl.id = a.class_lesson_id
     LEFT JOIN curriculums rl ON rl.id = c.rl_curriculum_id
     WHERE EXISTS (SELECT 1 FROM users tu WHERE tu.id = ? AND tu.role = 'teacher' AND tu.disabled = 0)
     ORDER BY COALESCE(cl.order_index, 999) ASC, a.created_at DESC`,
    [user.id]
  );

  const studentRows = await queryAll<RawStudentRow>(
    `SELECT sa.id as student_assignment_id, sa.assignment_id, sa.student_id,
            u.name as student_name, u.avatar_color as student_avatar_color,
            sa.status, sa.updated_at, sa.score, sa.score_total, sa.score_band,
            (SELECT COUNT(*) FROM submission_versions sv WHERE sv.student_assignment_id = sa.id) as version_count
     FROM student_assignments sa
     JOIN classes c ON c.id = sa.class_id
     JOIN users u ON u.id = sa.student_id
     WHERE EXISTS (SELECT 1 FROM users tu WHERE tu.id = ? AND tu.role = 'teacher' AND tu.disabled = 0)
     ORDER BY u.name ASC`,
    [user.id]
  );

  const rowsByAsg = new Map<string, RawStudentRow[]>();
  for (const r of studentRows) {
    const arr = rowsByAsg.get(r.assignment_id) ?? [];
    arr.push(r);
    rowsByAsg.set(r.assignment_id, arr);
  }

  const enriched = assignments.map((a) => {
    const rows = rowsByAsg.get(a.id) ?? [];
    const notSubmitted = rows.filter((r) => r.status === "not_submitted");
    const submitted = rows.filter((r) => r.status !== "not_submitted");
    const pendingGrade = rows.filter(
      (r) => r.status === "pending_feedback" || r.status === "pending_recheck"
    );
    const completed = rows.filter((r) => r.status === "completed");

    const weekNumber =
      a.lesson_order_index !== null
        ? Math.ceil(a.lesson_order_index / Math.max(1, Number(a.lessons_per_week) || 2))
        : null;

    return {
      ...a,
      week_number: weekNumber,
      total_count: rows.length,
      submitted_count: submitted.length,
      not_submitted_count: notSubmitted.length,
      pending_grade_count: pendingGrade.length,
      completed_count: completed.length,
      not_submitted_students: notSubmitted,
      submitted_students: submitted,
    };
  });

  return NextResponse.json({
    classes,
    assignments: enriched,
  });
}
