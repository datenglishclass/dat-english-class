import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { assertTeacherOwnsClass, getCurrentUser } from "@/lib/auth";
import { execute, queryAll, queryOne } from "@/lib/db";
import { notifyEach } from "@/lib/push";
import { formatDueVi } from "@/lib/reminders";
import { autoDocTitle, docUrlSchema, studentDocUrl as docUrlFor } from "@/lib/assignment-doc";
import {
  BridgeError,
  IELTS_MODES,
  listIeltsTests,
  modeLabel,
  skillOfTest,
} from "@/lib/ielts-bridge";

const targetFields = {
  dueDate: z.string().nullable().optional(),
  classLessonId: z.string().nullable().optional(),
  studentId: z.string().nullable().optional(),
  studentIds: z.array(z.string()).optional(),
};

// Speaking/Writing, and Reading/Listening handed in the same way (a Google Docs link, marked by the teacher)
const createAssignmentSchema = z.object({
  title: z.string().min(2),
  prompt: z.string().min(3),
  skill: z.enum(["speaking", "writing", "reading", "listening"]),
  partOrTask: z.string().min(2),
  templateDocUrl: docUrlSchema.optional().default(""),
  templateDocTitle: z.string().optional().default(""),
  makeCopyPerStudent: z.boolean().optional().default(false),
  ...targetFields,
});

// Reading/Listening: the work happens on IELTS DAT English, so it is a test + part, not a doc.
const createRlSchema = z.object({
  skill: z.enum(["reading", "listening"]),
  ieltsTestId: z.string().min(1).max(160),
  ieltsMode: z.enum(IELTS_MODES),
  title: z.string().max(200).optional().default(""),
  prompt: z.string().max(4000).optional().default(""),
  ...targetFields,
});

type Prepared = {
  title: string;
  prompt: string;
  skill: string;
  partOrTask: string;
  templateDocUrl: string;
  templateDocTitle: string;
  makeCopy: boolean;
  ielts: { testId: string; mode: string; title: string } | null;
};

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

  const body = await req.json().catch(() => null);
  // A test on IELTS DAT English is given by its id; without one it is ordinary homework
  const onIelts = Boolean(
    body && (body.skill === "reading" || body.skill === "listening") && body.ieltsTestId
  );

  let prep: Prepared;
  let data: z.infer<typeof createRlSchema> | z.infer<typeof createAssignmentSchema>;
  if (onIelts) {
    const parsed = createRlSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Vui lòng chọn đề và phần cần làm." }, { status: 400 });
    }
    const d = parsed.data;
    data = d;
    const cls = await queryOne<{ ielts_class_code: string }>(
      "SELECT ielts_class_code FROM classes WHERE id = ?",
      [classId]
    );
    if (!cls?.ielts_class_code) {
      return NextResponse.json(
        { error: "Lớp này chưa nối với IELTS DAT English. Nối lớp ở tab Giáo trình → Reading/Listening trước." },
        { status: 409 }
      );
    }
    let tests;
    try {
      tests = await listIeltsTests(cls.ielts_class_code);
    } catch (e) {
      const msg = e instanceof BridgeError ? e.message : "Không lấy được danh sách đề.";
      return NextResponse.json({ error: msg }, { status: 502 });
    }
    const test = tests.find((t) => t.id === d.ieltsTestId);
    if (!test) {
      return NextResponse.json({ error: "Không còn đề này bên IELTS DAT English." }, { status: 404 });
    }
    const skill = skillOfTest(test);
    if (skill !== d.skill) {
      return NextResponse.json(
        { error: `Đề này là bài ${skill === "listening" ? "Listening" : "Reading"}.` },
        { status: 400 }
      );
    }
    const part = d.ieltsMode === "full" ? null : test.passages.find((p) => `p${p.n}` === d.ieltsMode);
    if (d.ieltsMode !== "full" && !part) {
      return NextResponse.json({ error: "Đề này không có phần đó." }, { status: 400 });
    }
    const label = modeLabel(skill, d.ieltsMode, test.passages.length);
    const autoTitle =
      `${test.title} · ${part ? label : "Full test"}` +
      (part?.title && skill === "reading" ? ` (${part.title})` : "");
    prep = {
      title: d.title.trim() || autoTitle.slice(0, 200),
      prompt: d.prompt.trim(),
      skill,
      partOrTask: label,
      templateDocUrl: "",
      templateDocTitle: "",
      makeCopy: false,
      ielts: { testId: test.id, mode: d.ieltsMode, title: test.title },
    };
  } else {
    const parsed = createAssignmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Vui lòng nhập đầy đủ tiêu đề, đề bài, kỹ năng và Part/Task." },
        { status: 400 }
      );
    }
    const d = parsed.data;
    data = d;
    const templateDocUrl = d.templateDocUrl.trim();
    prep = {
      title: d.title.trim(),
      prompt: d.prompt.trim(),
      skill: d.skill,
      partOrTask: d.partOrTask.trim(),
      templateDocUrl,
      templateDocTitle:
        d.templateDocTitle.trim() || (templateDocUrl ? autoDocTitle(d.title.trim()) : ""),
      makeCopy: Boolean(d.makeCopyPerStudent && templateDocUrl),
      ielts: null,
    };
  }

  const now = new Date().toISOString();
  const assignmentId = `asg-${crypto.randomUUID().slice(0, 8)}`;

  const individualStudentId =
    data.studentIds && data.studentIds.length === 1
      ? data.studentIds[0]
      : data.studentId || null;

  await execute(
    `INSERT INTO assignments
     (id, class_id, class_lesson_id, student_id, title, prompt, skill, part_or_task, due_date, template_doc_url, template_doc_title, make_copy_per_student, created_by, created_at,
      ielts_test_id, ielts_mode, ielts_test_title)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      assignmentId,
      classId,
      data.classLessonId || null,
      individualStudentId,
      prep.title,
      prep.prompt,
      prep.skill,
      prep.partOrTask,
      data.dueDate || null,
      prep.templateDocUrl,
      prep.templateDocTitle,
      prep.makeCopy ? 1 : 0,
      user.id,
      now,
      prep.ielts?.testId ?? "",
      prep.ielts?.mode ?? "",
      prep.ielts?.title ?? "",
    ]
  );

  let targetStudents: Array<{ student_id: string; name: string }> = [];
  if (data.studentIds && data.studentIds.length > 0) {
    const placeholders = data.studentIds.map(() => "?").join(",");
    targetStudents = await queryAll<{ student_id: string; name: string }>(
      `SELECT ce.student_id, u.name
       FROM class_enrollments ce
       JOIN users u ON u.id = ce.student_id
       WHERE ce.class_id = ? AND ce.student_id IN (${placeholders})`,
      [classId, ...data.studentIds]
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

  const dueText = data.dueDate ? formatDueVi(data.dueDate) : "";
  const createdIds: string[] = [];
  const pushes: Parameters<typeof notifyEach>[0] = [];
  for (const s of targetStudents) {
    const saId = `sa-${crypto.randomUUID().slice(0, 8)}`;
    const studentDocUrl = docUrlFor(prep.templateDocUrl, prep.makeCopy, s.name, prep.title);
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
        title:
          prep.skill === "reading" || prep.skill === "listening"
            ? `Bài ${prep.skill === "listening" ? "Listening" : "Reading"} mới`
            : "Bài tập mới",
        body: dueText ? `${prep.title} · hạn ${dueText}` : prep.title,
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
