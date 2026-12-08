import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { assertTeacherOwnsClass, getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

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

/**
 * Generates a real Google Docs per-student copy URL when the teacher attaches
 * a Google Docs template link and enables "Tạo bản sao cho mỗi học sinh".
 */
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
  ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Không có quyền giao bài." }, { status: 403 });
  }

  const { id: classId } = await context.params;
  if (!assertTeacherOwnsClass(user.id, classId)) {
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

  const db = getDb();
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

  db.prepare(
    `INSERT INTO assignments
     (id, class_id, class_lesson_id, student_id, title, prompt, skill, part_or_task, due_date, template_doc_url, template_doc_title, make_copy_per_student, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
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
    now
  );

  let targetStudents: Array<{ student_id: string; name: string }> = [];
  if (parsed.data.studentIds && parsed.data.studentIds.length > 0) {
    const placeholders = parsed.data.studentIds.map(() => "?").join(",");
    targetStudents = db
      .prepare(
        `SELECT ce.student_id, u.name
         FROM class_enrollments ce
         JOIN users u ON u.id = ce.student_id
         WHERE ce.class_id = ? AND ce.student_id IN (${placeholders})`
      )
      .all(classId, ...parsed.data.studentIds) as Array<{
      student_id: string;
      name: string;
    }>;
  } else if (individualStudentId) {
    const row = db
      .prepare("SELECT id as student_id, name FROM users WHERE id = ?")
      .get(individualStudentId) as { student_id: string; name: string } | undefined;
    if (row) targetStudents = [row];
  } else {
    targetStudents = db
      .prepare(
        `SELECT ce.student_id, u.name
         FROM class_enrollments ce
         JOIN users u ON u.id = ce.student_id
         WHERE ce.class_id = ?`
      )
      .all(classId) as Array<{ student_id: string; name: string }>;
  }

  const insertSA = db.prepare(
    `INSERT OR IGNORE INTO student_assignments (id, assignment_id, student_id, class_id, status, student_doc_url, updated_at)
     VALUES (?, ?, ?, ?, 'not_submitted', ?, ?)`
  );

  const createdIds: string[] = [];
  for (const s of targetStudents) {
    const saId = `sa-${crypto.randomUUID().slice(0, 8)}`;
    const studentDocUrl = makeCopy
      ? buildStudentCopyUrl(templateDocUrl, s.name, parsed.data.title.trim())
      : templateDocUrl;
    insertSA.run(saId, assignmentId, s.student_id, classId, studentDocUrl, now);
    createdIds.push(saId);
  }

  return NextResponse.json(
    {
      id: assignmentId,
      assignedCount: createdIds.length,
      studentAssignmentIds: createdIds,
    },
    { status: 201 }
  );
}
