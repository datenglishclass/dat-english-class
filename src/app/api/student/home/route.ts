import { NextResponse } from "next/server";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getCurrentUser } from "@/lib/auth";
import { queryAll, queryOne } from "@/lib/db";
import { getStreakHubData } from "@/lib/streaks";
import { syncStudentIelts } from "@/lib/ielts-bridge";

export async function GET() {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  if (user.role !== "student") {
    return NextResponse.json({ error: "Trang này dành cho học sinh." }, { status: 403 });
  }

  // Reading/Listening scores come from IELTS DAT English (throttled per student)
  await syncStudentIelts(user.id).catch(() => 0);

  const classes = await queryAll(
    `SELECT c.id, c.name, c.target_band, c.schedule_label, u.name as teacher_name, ce.target_band as student_target_band
     FROM class_enrollments ce
     JOIN classes c ON c.id = ce.class_id
     JOIN users u ON u.id = c.teacher_id
     WHERE ce.student_id = ?
     ORDER BY ce.joined_at DESC`,
    [user.id]
  );

  const rawItems = await queryAll<Record<string, unknown>>(
    `SELECT sa.id as student_assignment_id, sa.status, sa.updated_at, sa.class_id,
            a.id as assignment_id, a.title, a.prompt, a.skill, a.part_or_task, a.due_date, a.created_at,
            a.make_copy_per_student,
            sa.score, sa.score_total, sa.score_band,
            cl.order_index as lesson_order_index,
            CASE WHEN cl.track = 'rl' THEN COALESCE(rl.lessons_per_week, 2) ELSE 2 END as lessons_per_week,
            cl.title as lesson_title,
            c.name as class_name,
            (SELECT COUNT(*) FROM submission_versions sv WHERE sv.student_assignment_id = sa.id) as version_count,
            (SELECT f.next_action_goal FROM feedbacks f WHERE f.student_assignment_id = sa.id AND f.status = 'sent' ORDER BY f.sent_at DESC LIMIT 1) as latest_goal,
            (SELECT f.sent_at FROM feedbacks f WHERE f.student_assignment_id = sa.id AND f.status = 'sent' ORDER BY f.sent_at DESC LIMIT 1) as latest_feedback_sent_at,
            (SELECT f.recheck_outcome FROM feedbacks f WHERE f.student_assignment_id = sa.id AND f.status = 'sent' ORDER BY f.sent_at DESC LIMIT 1) as latest_recheck_outcome
     FROM student_assignments sa
     JOIN assignments a ON a.id = sa.assignment_id
     JOIN classes c ON c.id = sa.class_id
     LEFT JOIN class_lessons cl ON cl.id = a.class_lesson_id
     LEFT JOIN curriculums rl ON rl.id = c.rl_curriculum_id
     WHERE sa.student_id = ?
     ORDER BY COALESCE(cl.order_index, 999) ASC, sa.updated_at DESC`,
    [user.id]
  );

  const items: Array<Record<string, unknown>> = rawItems.map((row) => {
    const orderIdx =
      typeof row.lesson_order_index === "number" ? row.lesson_order_index : null;
    return {
      ...row,
      week_number:
        orderIdx !== null
          ? Math.ceil(orderIdx / Math.max(1, Number(row.lessons_per_week) || 2))
          : null,
    };
  });

  const sentFeedbackCountRow = await queryOne<{ cnt: number }>(
    `SELECT COUNT(*) as cnt
     FROM feedbacks f
     JOIN student_assignments sa ON sa.id = f.student_assignment_id
     WHERE sa.student_id = ? AND f.status = 'sent'`,
    [user.id]
  );

  const toSubmit = items.filter((i) => i.status === "not_submitted");
  const needsRevision = items.filter((i) => i.status === "revision_requested");
  const submittedAndDone = items.filter(
    (i) =>
      i.status === "pending_feedback" ||
      i.status === "pending_recheck" ||
      i.status === "completed"
  );
  const newFeedback = items.filter((i) => Boolean(i.latest_feedback_sent_at));

  const streakHub = await getStreakHubData(user);

  return NextResponse.json({
    student: user,
    classes,
    toSubmit,
    needsRevision,
    submittedAndDone,
    newFeedback,
    sentFeedbackCount: sentFeedbackCountRow?.cnt ?? 0,
    streakSummary: streakHub.myStreak
      ? {
          currentStreak: streakHub.myStreak.currentStreak,
          longestStreak: streakHub.myStreak.longestStreak,
          activeToday: streakHub.myStreak.activeToday,
          nextMilestoneDays: streakHub.myStreak.nextMilestoneDays,
          daysToNextMilestone: streakHub.myStreak.daysToNextMilestone,
        }
      : null,
    allItems: items,
  });
}
