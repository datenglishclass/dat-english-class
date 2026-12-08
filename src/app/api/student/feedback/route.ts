import { NextResponse } from "next/server";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function GET() {
  ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }
  if (user.role !== "student") {
    return NextResponse.json(
      { error: "Trang này dành cho học sinh." },
      { status: 403 }
    );
  }

  const db = getDb();

  // Strictly scoped to this student and ONLY sent feedbacks (never drafts or teacher_private_note!)
  const rows = db
    .prepare(
      `SELECT f.id as feedback_id,
              f.student_assignment_id,
              f.strengths,
              f.areas_to_improve,
              f.next_action_goal,
              f.anchors_json,
              f.require_revision,
              f.recheck_outcome,
              f.feedback_file_id,
              f.sent_at,
              pf.original_name as feedback_file_name,
              sa.status as assignment_status,
              a.title as assignment_title,
              a.skill,
              a.part_or_task,
              c.name as class_name,
              t.name as teacher_name
       FROM feedbacks f
       JOIN student_assignments sa ON sa.id = f.student_assignment_id
       JOIN assignments a ON a.id = sa.assignment_id
       JOIN classes c ON c.id = sa.class_id
       JOIN users t ON t.id = f.teacher_id
       LEFT JOIN private_files pf ON pf.id = f.feedback_file_id
       WHERE sa.student_id = ? AND f.status = 'sent'
       ORDER BY f.sent_at DESC, f.created_at DESC`
    )
    .all(user.id) as Array<{
    feedback_id: string;
    student_assignment_id: string;
    strengths: string;
    areas_to_improve: string;
    next_action_goal: string;
    anchors_json: string;
    require_revision: number;
    recheck_outcome: string | null;
    feedback_file_id: string | null;
    feedback_file_name: string | null;
    sent_at: string | null;
    assignment_status: string;
    assignment_title: string;
    skill: "speaking" | "writing";
    part_or_task: string;
    class_name: string;
    teacher_name: string;
  }>;

  const feedbacks = rows.map((r) => {
    let anchors: Array<{ label?: string; note?: string; seconds?: number }> = [];
    try {
      const parsed = JSON.parse(r.anchors_json || "[]");
      if (Array.isArray(parsed)) anchors = parsed;
    } catch {
      anchors = [];
    }
    return {
      ...r,
      anchors,
    };
  });

  return NextResponse.json({
    student: { id: user.id, name: user.name },
    feedbacks,
  });
}
