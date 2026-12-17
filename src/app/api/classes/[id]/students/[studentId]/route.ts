import { NextResponse } from "next/server";
import { ensureBootstrapped } from "@/lib/bootstrap";
import {
  assertStudentInClass,
  assertTeacherOwnsClass,
  getCurrentUser,
} from "@/lib/auth";
import { execute, queryAll, queryOne } from "@/lib/db";
import { deletePrivateFiles } from "@/lib/storage";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string; studentId: string }> }
) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

  const { id: classId, studentId } = await context.params;
  const isTeacher =
    user.role === "teacher" && (await assertTeacherOwnsClass(user.id, classId));
  const isSelfStudent =
    user.role === "student" &&
    user.id === studentId &&
    (await assertStudentInClass(user.id, classId));

  if (!isTeacher && !isSelfStudent) {
    return NextResponse.json(
      { error: "Bạn không có quyền xem hồ sơ học sinh này." },
      { status: 403 }
    );
  }

  const classInfo = await queryOne(
    "SELECT id, name, target_band, schedule_label FROM classes WHERE id = ?",
    [classId]
  );

  const student = await queryOne(
    `SELECT u.id, u.name, u.email, u.avatar_color, ce.target_band, ce.joined_at
     FROM class_enrollments ce
     JOIN users u ON u.id = ce.student_id
     WHERE ce.class_id = ? AND ce.student_id = ?`,
    [classId, studentId]
  );

  if (!student) {
    return NextResponse.json(
      { error: "Học sinh không thuộc lớp học này." },
      { status: 404 }
    );
  }

  const items = await queryAll<{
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
    ielts_test_id: string;
  }>(
    `SELECT sa.id as student_assignment_id, sa.status, sa.updated_at,
            sa.score, sa.score_total, sa.score_band, sa.scored_at,
            a.id as assignment_id, a.title, a.prompt, a.skill, a.part_or_task, a.due_date, a.created_at, a.ielts_test_id
     FROM student_assignments sa
     JOIN assignments a ON a.id = sa.assignment_id
     WHERE sa.class_id = ? AND sa.student_id = ?
     ORDER BY a.created_at DESC`,
    [classId, studentId]
  );

  const enriched = await Promise.all(
    items.map(async (item) => {
      const saId = item.student_assignment_id;
      const versions = await queryAll(
        `SELECT sv.*, pf.original_name as audio_original_name, pf.mime_type as audio_mime_type
         FROM submission_versions sv
         LEFT JOIN private_files pf ON pf.id = sv.audio_file_id
         WHERE sv.student_assignment_id = ?
         ORDER BY sv.version_number ASC`,
        [saId]
      );

      const rawFbs = isTeacher
        ? await queryAll<Record<string, unknown>>(
            "SELECT * FROM feedbacks WHERE student_assignment_id = ? ORDER BY created_at ASC",
            [saId]
          )
        : await queryAll<Record<string, unknown>>(
            `SELECT id, student_assignment_id, submission_version_id, teacher_id, status,
                    strengths, areas_to_improve, next_action_goal, anchors_json,
                    criteria_scores_json, require_revision, recheck_outcome, sent_at, created_at, updated_at
             FROM feedbacks
             WHERE student_assignment_id = ? AND status = 'sent'
             ORDER BY created_at ASC`,
            [saId]
          );

      const feedbacks = rawFbs.map((f) => ({
        ...f,
        anchors: f.anchors_json ? JSON.parse(f.anchors_json as string) : [],
        criteria_scores: f.criteria_scores_json
          ? JSON.parse(f.criteria_scores_json as string)
          : null,
      }));

      return { ...item, versions, feedbacks };
    })
  );

  const buildSkillTab = (skill: "speaking" | "writing") => {
    const history = enriched.filter((i) => i.skill === skill);
    let currentGoal: {
      goal: string;
      assignmentTitle: string;
      sentAt: string;
      studentAssignmentId: string;
      recheckOutcome: string | null;
    } | null = null;

    for (const h of history) {
      const sentFbs = (h.feedbacks as Array<Record<string, unknown>>).filter(
        (f) =>
          f.status === "sent" &&
          typeof f.next_action_goal === "string" &&
          f.next_action_goal.trim().length > 0
      );
      if (sentFbs.length > 0) {
        const latest = sentFbs[sentFbs.length - 1];
        const ts = (latest.sent_at as string) || (latest.updated_at as string);
        if (!currentGoal || ts > currentGoal.sentAt) {
          currentGoal = {
            goal: latest.next_action_goal as string,
            assignmentTitle: h.title,
            sentAt: ts,
            studentAssignmentId: h.student_assignment_id,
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
    readingListening: enriched
      .filter((i) => i.skill === "reading" || i.skill === "listening")
      .map(({ versions: _v, feedbacks: _f, ...rest }) => rest),
  });
}

/**
 * Teacher removes a student from the class (their work in this class goes
 * too). If the student is in no other class, the account is deleted as well.
 */
export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string; studentId: string }> }
) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  const { id: classId, studentId } = await context.params;
  if (
    !user ||
    user.role !== "teacher" ||
    !(await assertTeacherOwnsClass(user.id, classId)) ||
    !(await assertStudentInClass(studentId, classId))
  ) {
    return NextResponse.json(
      { error: "Bạn không có quyền xóa học sinh này khỏi lớp." },
      { status: 403 }
    );
  }
  const files = await queryAll<{ storage_key: string }>(
    "SELECT storage_key FROM private_files WHERE class_id = ? AND owner_student_id = ?",
    [classId, studentId]
  );
  const messageFiles = await queryAll<{ storage_key: string }>(
    `SELECT f.storage_key FROM message_files f JOIN messages m ON m.id = f.message_id
     WHERE m.student_id = ? OR m.sender_id = ?`,
    [studentId, studentId]
  );
  await execute(
    "DELETE FROM student_assignments WHERE class_id = ? AND student_id = ?",
    [classId, studentId]
  );
  await execute("DELETE FROM assignments WHERE class_id = ? AND student_id = ?", [
    classId,
    studentId,
  ]);
  await execute(
    "DELETE FROM class_enrollments WHERE class_id = ? AND student_id = ?",
    [classId, studentId]
  );
  const other = await queryOne(
    "SELECT id FROM class_enrollments WHERE student_id = ?",
    [studentId]
  );
  let accountDeleted = false;
  if (!other) {
    await execute("DELETE FROM users WHERE id = ? AND role = 'student'", [studentId]);
    accountDeleted = true;
  }
  if (accountDeleted) {
    // Their messages went with the account (ON DELETE CASCADE); drop the stored files too.
    files.push(...messageFiles);
  }
  await deletePrivateFiles(files.map((f) => f.storage_key)).catch(() => {});
  return NextResponse.json({ ok: true, accountDeleted });
}
