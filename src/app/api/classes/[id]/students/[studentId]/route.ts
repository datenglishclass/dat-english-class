import { NextResponse } from "next/server";
import { ensureBootstrapped } from "@/lib/bootstrap";
import {
  assertStudentInClass,
  assertTeacherOwnsClass,
  getCurrentUser,
} from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string; studentId: string }> }
) {
  ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

  const { id: classId, studentId } = await context.params;
  const isTeacher = user.role === "teacher" && assertTeacherOwnsClass(user.id, classId);
  const isSelfStudent =
    user.role === "student" &&
    user.id === studentId &&
    assertStudentInClass(user.id, classId);

  if (!isTeacher && !isSelfStudent) {
    return NextResponse.json(
      { error: "Bạn không có quyền xem hồ sơ học sinh này." },
      { status: 403 }
    );
  }

  const db = getDb();
  const classInfo = db
    .prepare("SELECT id, name, target_band, schedule_label FROM classes WHERE id = ?")
    .get(classId);

  const student = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.avatar_color, ce.target_band, ce.joined_at
       FROM class_enrollments ce
       JOIN users u ON u.id = ce.student_id
       WHERE ce.class_id = ? AND ce.student_id = ?`
    )
    .get(classId, studentId);

  if (!student) {
    return NextResponse.json(
      { error: "Học sinh không thuộc lớp học này." },
      { status: 404 }
    );
  }

  const items = db
    .prepare(
      `SELECT sa.id as student_assignment_id, sa.status, sa.updated_at,
              a.id as assignment_id, a.title, a.prompt, a.skill, a.part_or_task, a.due_date, a.created_at
       FROM student_assignments sa
       JOIN assignments a ON a.id = sa.assignment_id
       WHERE sa.class_id = ? AND sa.student_id = ?
       ORDER BY a.created_at DESC`
    )
    .all(classId, studentId) as Array<{
    student_assignment_id: string;
    status: string;
    updated_at: string;
    assignment_id: string;
    title: string;
    prompt: string;
    skill: string;
    part_or_task: string;
    due_date: string | null;
    created_at: string;
  }>;

  const enriched = items.map((item) => {
    const saId = item.student_assignment_id as string;
    const versions = db
      .prepare(
        `SELECT sv.*, pf.original_name as audio_original_name, pf.mime_type as audio_mime_type
         FROM submission_versions sv
         LEFT JOIN private_files pf ON pf.id = sv.audio_file_id
         WHERE sv.student_assignment_id = ?
         ORDER BY sv.version_number ASC`
      )
      .all(saId);

    const rawFbs = isTeacher
      ? (db
          .prepare(
            "SELECT * FROM feedbacks WHERE student_assignment_id = ? ORDER BY created_at ASC"
          )
          .all(saId) as Array<Record<string, unknown>>)
      : (db
          .prepare(
            `SELECT id, student_assignment_id, submission_version_id, teacher_id, status,
                    strengths, areas_to_improve, next_action_goal, anchors_json,
                    criteria_scores_json, require_revision, recheck_outcome, sent_at, created_at, updated_at
             FROM feedbacks
             WHERE student_assignment_id = ? AND status = 'sent'
             ORDER BY created_at ASC`
          )
          .all(saId) as Array<Record<string, unknown>>);

    const feedbacks = rawFbs.map((f) => ({
      ...f,
      anchors: f.anchors_json ? JSON.parse(f.anchors_json as string) : [],
      criteria_scores: f.criteria_scores_json
        ? JSON.parse(f.criteria_scores_json as string)
        : null,
    }));

    return { ...item, versions, feedbacks };
  });

  const buildSkillTab = (skill: "speaking" | "writing") => {
    const history = enriched.filter((i) => i.skill === skill);
    // Find latest sent feedback goal across this skill
    let currentGoal: {
      goal: string;
      assignmentTitle: string;
      sentAt: string;
      studentAssignmentId: string;
      recheckOutcome: string | null;
    } | null = null;

    for (const h of history) {
      const sentFbs = (h.feedbacks as Array<Record<string, unknown>>).filter(
        (f) => f.status === "sent" && typeof f.next_action_goal === "string" && f.next_action_goal.trim().length > 0
      );
      if (sentFbs.length > 0) {
        const latest = sentFbs[sentFbs.length - 1];
        const ts = (latest.sent_at as string) || (latest.updated_at as string);
        if (!currentGoal || ts > currentGoal.sentAt) {
          currentGoal = {
            goal: latest.next_action_goal as string,
            assignmentTitle: h.title as string,
            sentAt: ts,
            studentAssignmentId: h.student_assignment_id as string,
            recheckOutcome: (latest.recheck_outcome as string | null) ?? null,
          };
        }
      }
    }

    return { currentGoal, history };
  };

  return NextResponse.json({
    classInfo,
    student,
    speaking: buildSkillTab("speaking"),
    writing: buildSkillTab("writing"),
  });
}
