import { NextResponse } from "next/server";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getCurrentUser } from "@/lib/auth";
import { queryAll } from "@/lib/db";
import { unreadCount } from "@/lib/messages";
import { vnDate } from "@/lib/reminders";

export const dynamic = "force-dynamic";

type Row = {
  sa_id: string;
  status: string;
  student_id: string;
  student_name: string;
  student_color: string;
  class_id: string;
  class_name: string;
  title: string;
  skill: string;
  due: string | null;
  submitted_at: string | null;
};

const BASE = `SELECT sa.id AS sa_id, sa.status, sa.student_id,
    u.name AS student_name, u.avatar_color AS student_color,
    c.id AS class_id, c.name AS class_name,
    a.title, a.skill, substr(a.due_date, 1, 10) AS due,
    (SELECT MAX(sv.submitted_at) FROM submission_versions sv WHERE sv.student_assignment_id = sa.id) AS submitted_at
  FROM student_assignments sa
  JOIN assignments a ON a.id = sa.assignment_id
  JOIN classes c ON c.id = sa.class_id
  JOIN users u ON u.id = sa.student_id AND u.disabled = 0`;

function shape(r: Row) {
  return {
    saId: r.sa_id,
    status: r.status,
    studentId: r.student_id,
    studentName: r.student_name,
    studentColor: r.student_color,
    classId: r.class_id,
    className: r.class_name,
    title: r.title,
    skill: r.skill,
    due: r.due,
    submittedAt: r.submitted_at,
  };
}

/** A teacher's to-do: work waiting to be marked, late work, and unread messages. */
export async function GET() {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  if (user.role !== "teacher") {
    return NextResponse.json({ error: "Chỉ thầy cô xem được trang này." }, { status: 403 });
  }

  const now = new Date();
  const today = vnDate(now);
  // Late work older than a month is history, not today's work.
  const monthAgo = vnDate(new Date(now.getTime() - 30 * 24 * 3600 * 1000));

  const [waiting, late, dueToday, unread] = await Promise.all([
    queryAll<Row>(
      `${BASE} WHERE sa.status IN ('pending_feedback', 'pending_recheck')
       ORDER BY submitted_at ASC LIMIT 200`
    ),
    queryAll<Row>(
      `${BASE} WHERE sa.status IN ('not_submitted', 'revision_requested')
         AND a.due_date IS NOT NULL AND substr(a.due_date, 1, 10) < ? AND substr(a.due_date, 1, 10) >= ?
       ORDER BY due ASC, u.name ASC LIMIT 200`,
      [today, monthAgo]
    ),
    queryAll<Row>(
      `${BASE} WHERE sa.status IN ('not_submitted', 'revision_requested')
         AND substr(a.due_date, 1, 10) = ?
       ORDER BY c.name ASC, a.title ASC, u.name ASC LIMIT 200`,
      [today]
    ),
    unreadCount(user),
  ]);

  return NextResponse.json({
    today,
    waiting: waiting.map(shape),
    late: late.map(shape),
    dueToday: dueToday.map(shape),
    unread,
  });
}
