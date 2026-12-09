import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { assertTeacherOwnsClass, getCurrentUser } from "@/lib/auth";
import { execute, queryAll, queryOne } from "@/lib/db";
import { notifyEach } from "@/lib/push";
import { formatDueVi } from "@/lib/reminders";

const createAssignmentSchema = z.object({
  title: z.string().min(2),
  prompt: z.string().min(3),
  skill: z.enum(["speaking", "writing"]),
  partOrTask: z.string().min(2),
  dueDate: z.string().nullable().optional(),
  classLessonId: z.string().nullable().optional(),
  studentId: z.string().nullable().optional(),
  studentIds: z.array(z.string()).optional(),
  templateDocUrl: z.string().optional().default(""),
  templateDocTitle: z.string().optional().default(""),
  makeCopyPerStudent: z.boolean().optional().default(false),
});

function buildStudentCopyUrl(
  templateUrl: string,
  studentName: string,
  assignmentTitle: string
): string {
  const trimmed = templateUrl.trim();
  if (!trimmed) return "";
  const copyTitle = encodeURIComponent(`${studentName} - ${assignmentTitle}`);
  const gdocMatch = /^(https:\/\/docs\.google\.com\/document\/d\/[a-zA-Z0-9_-]+)/.exec(
    trimmed
  );
  if (gdocMatch) {
    return `${gdocMatch[1]}/copy?title=${copyTitle}`;
  }
  return trimmed;
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Không có quyền giao bài." }, { status: 403 });
  }

  const { id: classId } = await context.params;
  if (!(await assertTeacherOwnsClass(user.id, classId))) {
    return NextResponse.json({ error: "Bạn không quản lý lớp này." }, { status: 403 });
  }

  const body = await req.json();
  const parsed = createAssignmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Vui lòng nhập đầy đủ tiêu đề, đề bài, kỹ năng và Part/Task." },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();
  const assignmentId = `asg-${crypto.randomUUID().slice(0, 8)}`;

  const individualStudentId =
    parsed.data.studentIds && parsed.data.studentIds.length === 1
      ? parsed.data.studentIds[0]
      : parsed.data.studentId || null;

  const templateDocUrl = parsed.data.templateDocUrl.trim();
  const templateDocTitle =
    parsed.data.templateDocTitle.trim() ||
    (templateDocUrl ? `${parsed.data.title.trim()} (Google Docs)` : "");
  const makeCopy = Boolean(parsed.data.makeCopyPerStudent && templateDocUrl);

  await execute(
    `INSERT INTO assignments
     (id, class_id, class_lesson_id, student_id, title, prompt, skill, part_or_task, due_date, template_doc_url, template_doc_title, make_copy_per_student, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      assignmentId,
      classId,
      parsed.data.classLessonId || null,
      individualStudentId,
      parsed.data.title.trim(),
      parsed.data.prompt.trim(),
      parsed.data.skill,
      parsed.data.partOrTask.trim(),
      parsed.data.dueDate || null,
      templateDocUrl,
      templateDocTitle,
      makeCopy ? 1 : 0,
      user.id,
      now,
    ]
  );

  let targetStudents: Array<{ student_id: string; name: string }> = [];
  if (parsed.data.studentIds && parsed.data.studentIds.length > 0) {
    const placeholders = parsed.data.studentIds.map(() => "?").join(",");
    targetStudents = await queryAll<{ student_id: string; name: string }>(
      `SELECT ce.student_id, u.name
       FROM class_enrollments ce
       JOIN users u ON u.id = ce.student_id
       WHERE ce.class_id = ? AND ce.student_id IN (${placeholders})`,
      [classId, ...parsed.data.studentIds]
    );
  } else if (individualStudentId) {
    const row = await queryOne<{ student_id: string; name: string }>(
      "SELECT id as student_id, name FROM users WHERE id = ?",
      [individualStudentId]
    );
    if (row) targetStudents = [row];
  } else {
    targetStudents = await queryAll<{ student_id: string; name: string }>(
      `SELECT ce.student_id, u.name
       FROM class_enrollments ce
       JOIN users u ON u.id = ce.student_id
       WHERE ce.class_id = ?`,
      [classId]
    );
  }

  const dueText = parsed.data.dueDate ? formatDueVi(parsed.data.dueDate) : "";
  const createdIds: string[] = [];
  const pushes: Parameters<typeof notifyEach>[0] = [];
  for (const s of targetStudents) {
    const saId = `sa-${crypto.randomUUID().slice(0, 8)}`;
    const studentDocUrl = makeCopy
      ? buildStudentCopyUrl(templateDocUrl, s.name, parsed.data.title.trim())
      : templateDocUrl;
    await execute(
      `INSERT INTO student_assignments (id, assignment_id, student_id, class_id, status, student_doc_url, updated_at)
       VALUES (?, ?, ?, ?, 'not_submitted', ?, ?)
       ON CONFLICT (assignment_id, student_id) DO NOTHING`,
      [saId, assignmentId, s.student_id, classId, studentDocUrl, now]
    );
    createdIds.push(saId);
    pushes.push({
      userId: s.student_id,
      payload: {
        title: "Bài tập mới",
        body: dueText
          ? `${parsed.data.title.trim()} · hạn ${dueText}`
          : parsed.data.title.trim(),
        url: `/student/assignments/${saId}`,
        tag: `assignment-${assignmentId}`,
      },
    });
  }
  notifyEach(pushes);

  return NextResponse.json(
    {
      id: assignmentId,
      assignedCount: createdIds.length,
      studentAssignmentIds: createdIds,
    },
    { status: 201 }
  );
}
