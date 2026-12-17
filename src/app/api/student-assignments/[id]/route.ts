import { lateJoinDocUrl } from "@/lib/assignment-doc";
import { NextResponse } from "next/server";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getAuthorizedStudentAssignment, getCurrentUser } from "@/lib/auth";
import { execute, queryAll, queryOne } from "@/lib/db";
import { syncIeltsResults } from "@/lib/ielts-bridge";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }

  const { id } = await context.params;
  const authRow = await getAuthorizedStudentAssignment(user, id);
  if (!authRow) {
    return NextResponse.json(
      { error: "Bạn không có quyền truy cập bài tập này." },
      { status: 403 }
    );
  }

  // A test on IELTS DAT English is scored there: refresh before showing (best effort)
  if (user.role === "student" && authRow.status !== "completed") {
    const kind = await queryOne<{ ielts_test_id: string }>(
      "SELECT a.ielts_test_id FROM assignments a WHERE a.id = ?",
      [authRow.assignment_id]
    );
    if (kind?.ielts_test_id) {
      await syncIeltsResults(authRow.class_id, { studentId: authRow.student_id }).catch(() => {});
    }
  }

  const detail = (await queryOne<Record<string, unknown>>(
    `SELECT sa.id, sa.assignment_id, sa.student_id, sa.class_id, sa.status, sa.student_doc_url, sa.updated_at,
            sa.score, sa.score_total, sa.score_band, sa.scored_at,
            a.title, a.prompt, a.skill, a.part_or_task, a.due_date, a.class_lesson_id,
            a.template_doc_url, a.template_doc_title, a.make_copy_per_student,
            a.ielts_test_id, a.ielts_mode, a.ielts_test_title,
            CASE WHEN c.ielts_class_code <> '' THEN 1 ELSE 0 END as ielts_linked,
            u.name as student_name, u.email as student_email, u.avatar_color as student_avatar_color,
            c.name as class_name, c.target_band as class_target_band,
            ce.target_band as student_target_band
     FROM student_assignments sa
     JOIN assignments a ON a.id = sa.assignment_id
     JOIN users u ON u.id = sa.student_id
     JOIN classes c ON c.id = sa.class_id
     LEFT JOIN class_enrollments ce ON ce.class_id = sa.class_id AND ce.student_id = sa.student_id
     WHERE sa.id = ?`,
    [id]
  ))!;

  // Students who joined after the assignment was given got no Docs link; fill it in now.
  if (!detail.student_doc_url && detail.template_doc_url) {
    const url = lateJoinDocUrl(
      {
        title: String(detail.title),
        template_doc_url: String(detail.template_doc_url),
        make_copy_per_student: Number(detail.make_copy_per_student),
      },
      String(detail.student_name)
    );
    if (url) {
      await execute("UPDATE student_assignments SET student_doc_url = ? WHERE id = ?", [url, id]);
      detail.student_doc_url = url;
    }
  }

  const versions = await queryAll(
    `SELECT sv.*, pf.original_name as audio_original_name, pf.mime_type as audio_mime_type, pf.size_bytes as audio_size_bytes
     FROM submission_versions sv
     LEFT JOIN private_files pf ON pf.id = sv.audio_file_id
     WHERE sv.student_assignment_id = ?
     ORDER BY sv.version_number ASC`,
    [id]
  );

  // Strict RBAC: Students NEVER see drafts or teacher_private_note!
  const rawFeedbacks =
    user.role === "teacher"
      ? await queryAll<Record<string, unknown>>(
          `SELECT f.*, u.name as teacher_name,
                  pf.original_name as feedback_file_name,
                  pf.mime_type as feedback_file_mime,
                  pf.size_bytes as feedback_file_size
           FROM feedbacks f
           JOIN users u ON u.id = f.teacher_id
           LEFT JOIN private_files pf ON pf.id = f.feedback_file_id
           WHERE f.student_assignment_id = ?
           ORDER BY f.created_at ASC`,
          [id]
        )
      : await queryAll<Record<string, unknown>>(
          `SELECT f.id, f.student_assignment_id, f.submission_version_id, f.teacher_id,
                  f.status, f.strengths, f.areas_to_improve, f.next_action_goal,
                  f.anchors_json, f.criteria_scores_json, f.require_revision,
                  f.recheck_outcome, f.feedback_file_id, f.sent_at, f.created_at, f.updated_at,
                  u.name as teacher_name,
                  pf.original_name as feedback_file_name,
                  pf.mime_type as feedback_file_mime,
                  pf.size_bytes as feedback_file_size
           FROM feedbacks f
           JOIN users u ON u.id = f.teacher_id
           LEFT JOIN private_files pf ON pf.id = f.feedback_file_id
           WHERE f.student_assignment_id = ? AND f.status = 'sent'
           ORDER BY f.created_at ASC`,
          [id]
        );

  const feedbacks = rawFeedbacks.map((f) => ({
    ...f,
    anchors: safeJsonParse(f.anchors_json as string, []),
    criteria_scores: f.criteria_scores_json
      ? safeJsonParse(f.criteria_scores_json as string, null)
      : null,
  }));

  const latestGoalRow =
    (await queryOne(
      `SELECT f.next_action_goal, f.sent_at, a.title as assignment_title, sa2.id as source_sa_id
       FROM feedbacks f
       JOIN student_assignments sa2 ON sa2.id = f.student_assignment_id
       JOIN assignments a ON a.id = sa2.assignment_id
       WHERE sa2.student_id = ? AND a.skill = ? AND f.status = 'sent' AND length(trim(f.next_action_goal)) > 0
       ORDER BY COALESCE(f.sent_at, f.updated_at) DESC
       LIMIT 1`,
      [authRow.student_id, detail.skill as string]
    )) ?? null;

  let siblings: Array<{
    id: string;
    student_id: string;
    student_name: string;
    status: string;
  }> = [];
  if (user.role === "teacher") {
    siblings = await queryAll<{
      id: string;
      student_id: string;
      student_name: string;
      status: string;
    }>(
      `SELECT sa.id, sa.student_id, u.name as student_name, sa.status
       FROM student_assignments sa
       JOIN users u ON u.id = sa.student_id
       WHERE sa.assignment_id = ?
       ORDER BY
         CASE sa.status
           WHEN 'pending_recheck' THEN 0
           WHEN 'pending_feedback' THEN 1
           WHEN 'revision_requested' THEN 2
           WHEN 'not_submitted' THEN 3
           ELSE 4
         END,
         u.name ASC`,
      [authRow.assignment_id]
    );
  }

  return NextResponse.json({
    detail,
    versions,
    feedbacks,
    latestSkillGoal: latestGoalRow,
    siblings,
  });
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
