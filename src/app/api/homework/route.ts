import { NextResponse } from "next/server";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

interface RawAssignment {
  id: string;
  class_id: string;
  class_name: string;
  class_lesson_id: string | null;
  lesson_order_index: number | null;
  lesson_title: string | null;
  title: string;
  skill: "speaking" | "writing";
  part_or_task: string;
  due_date: string | null;
  created_at: string;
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
  ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  if (user.role !== "teacher") {
    return NextResponse.json({ error: "Chỉ giáo viên được xem trang này." }, { status: 403 });
  }

  const db = getDb();
  const classes = db
    .prepare(
      "SELECT id, name, target_band FROM classes WHERE teacher_id = ? ORDER BY created_at DESC"
    )
    .all(user.id) as Array<{ id: string; name: string; target_band: string | null }>;

  const assignments = db
    .prepare(
      `SELECT a.id, a.class_id, c.name as class_name, a.class_lesson_id,
              cl.order_index as lesson_order_index, cl.title as lesson_title,
              a.title, a.skill, a.part_or_task, a.due_date, a.created_at
       FROM assignments a
       JOIN classes c ON c.id = a.class_id
       LEFT JOIN class_lessons cl ON cl.id = a.class_lesson_id
       WHERE c.teacher_id = ?
       ORDER BY COALESCE(cl.order_index, 999) ASC, a.created_at DESC`
    )
    .all(user.id) as unknown as RawAssignment[];

  const studentRows = db
    .prepare(
      `SELECT sa.id as student_assignment_id, sa.assignment_id, sa.student_id,
              u.name as student_name, u.avatar_color as student_avatar_color,
              sa.status, sa.updated_at,
              (SELECT COUNT(*) FROM submission_versions sv WHERE sv.student_assignment_id = sa.id) as version_count
       FROM student_assignments sa
       JOIN classes c ON c.id = sa.class_id
       JOIN users u ON u.id = sa.student_id
       WHERE c.teacher_id = ?
       ORDER BY u.name ASC`
    )
    .all(user.id) as unknown as RawStudentRow[];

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

    // 2 lessons per week: Lesson 1-2 => Week 1, Lesson 3-4 => Week 2, ...
    const weekNumber =
      a.lesson_order_index !== null
        ? Math.ceil(a.lesson_order_index / 2)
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
