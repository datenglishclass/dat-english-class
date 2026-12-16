import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { assertTeacherOwnsClass, getCurrentUser } from "@/lib/auth";
import { notifyEach } from "@/lib/push";
import { formatDueVi } from "@/lib/reminders";
import { autoDocTitle, docUrlSchema, studentDocUrl } from "@/lib/assignment-doc";
import { execute, queryAll, queryOne } from "@/lib/db";
import { deletePrivateFiles } from "@/lib/storage";

const PARTS: Record<string, string[]> = {
  speaking: ["Part 1", "Part 2", "Part 3"],
  writing: ["Task 1", "Task 2"],
};

const patchSchema = z.object({
  title: z.string().trim().min(2).max(200),
  // Reading/Listening may have no note: checked below per skill
  prompt: z.string().trim().max(8000),
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  notify: z.boolean().default(false),
  // Optional, so a page opened before these existed can still save.
  partOrTask: z.string().optional(),
  docUrl: docUrlSchema.optional(),
  docTitle: z.string().trim().max(200).optional(),
  makeCopy: z.boolean().optional(),
});

type AssignmentRow = {
  id: string;
  class_id: string;
  title: string;
  prompt: string;
  due_date: string | null;
  skill: string;
  part_or_task: string;
  template_doc_url: string;
  template_doc_title: string;
  make_copy_per_student: number;
};

async function loadForTeacher(id: string): Promise<AssignmentRow | NextResponse> {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Không có quyền sửa bài tập." }, { status: 403 });
  }
  const row = await queryOne<AssignmentRow>(
    `SELECT id, class_id, title, prompt, due_date, skill, part_or_task,
            template_doc_url, template_doc_title, make_copy_per_student
     FROM assignments WHERE id = ?`,
    [id]
  );
  if (!row) {
    return NextResponse.json({ error: "Bài tập này đã bị xóa." }, { status: 404 });
  }
  if (!(await assertTeacherOwnsClass(user.id, row.class_id))) {
    return NextResponse.json({ error: "Bạn không quản lý lớp này." }, { status: 403 });
  }
  return row;
}

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const row = await loadForTeacher((await context.params).id);
  if (row instanceof NextResponse) return row;
  return NextResponse.json({
    title: row.title,
    prompt: row.prompt,
    dueDate: row.due_date?.slice(0, 10) ?? null,
    partOrTask: row.part_or_task,
    // Keep an unusual older value selectable.
    partOptions: [...new Set([...(PARTS[row.skill] ?? []), row.part_or_task])].filter(Boolean),
    docUrl: row.template_doc_url,
    // Empty = the name follows the assignment title.
    docTitle: row.template_doc_title === autoDocTitle(row.title) ? "" : row.template_doc_title,
    // New links default to "a copy each" for Writing, as when giving the assignment.
    makeCopy: row.template_doc_url
      ? Number(row.make_copy_per_student) === 1
      : row.skill === "writing",
    // Reading/Listening: the test and part are fixed; only title, note and due date change
    ielts: row.skill === "reading" || row.skill === "listening",
  });
}

/** Fix what was given. Submissions and feedback are untouched. */
export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const row = await loadForTeacher((await context.params).id);
  if (row instanceof NextResponse) return row;
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const badLink = parsed.error.issues.some((i) => i.path[0] === "docUrl");
    return NextResponse.json(
      {
        error: badLink
          ? "Link Google Docs phải là một địa chỉ web đầy đủ, bắt đầu bằng https://"
          : "Cần có tiêu đề, đề bài và hạn nộp đúng dạng ngày.",
      },
      { status: 400 }
    );
  }
  const { title, prompt, dueDate, notify } = parsed.data;
  const ielts = row.skill === "reading" || row.skill === "listening";
  if (!ielts && prompt.length < 3) {
    return NextResponse.json({ error: "Cần có tiêu đề, đề bài và hạn nộp đúng dạng ngày." }, { status: 400 });
  }
  const partOrTask = ielts ? row.part_or_task : parsed.data.partOrTask ?? row.part_or_task;
  if (partOrTask !== row.part_or_task && !PARTS[row.skill]?.includes(partOrTask)) {
    return NextResponse.json({ error: "Part/Task không hợp với kỹ năng của bài." }, { status: 400 });
  }
  const docUrl = ielts ? "" : parsed.data.docUrl ?? row.template_doc_url;
  const makeCopy =
    docUrl !== "" && (parsed.data.makeCopy ?? Number(row.make_copy_per_student) === 1);
  const oldDocTitle =
    row.template_doc_title === autoDocTitle(row.title) ? "" : row.template_doc_title;
  const docTitle = docUrl
    ? (parsed.data.docTitle ?? oldDocTitle) || autoDocTitle(title)
    : "";

  await execute(
    `UPDATE assignments
     SET title = ?, prompt = ?, due_date = ?, part_or_task = ?,
         template_doc_url = ?, template_doc_title = ?, make_copy_per_student = ?
     WHERE id = ?`,
    [title, prompt, dueDate, partOrTask, docUrl, docTitle, makeCopy ? 1 : 0, row.id]
  );

  // Each student's link is built from the template and the title. The link a
  // student handed in lives on their submission, so it is not affected.
  const linksChanged =
    docUrl !== row.template_doc_url ||
    (docUrl !== "" &&
      (title !== row.title || makeCopy !== (Number(row.make_copy_per_student) === 1)));
  const students = !linksChanged ? [] : await queryAll<{
    id: string;
    name: string;
    student_doc_url: string;
  }>(
    `SELECT sa.id, u.name, sa.student_doc_url FROM student_assignments sa
     JOIN users u ON u.id = sa.student_id WHERE sa.assignment_id = ?`,
    [row.id]
  );
  for (const s of students) {
    const url = studentDocUrl(docUrl, makeCopy, s.name, title);
    if (url !== s.student_doc_url) {
      await execute("UPDATE student_assignments SET student_doc_url = ? WHERE id = ?", [url, s.id]);
    }
  }

  if (notify) {
    const waiting = await queryAll<{ id: string; student_id: string }>(
      `SELECT sa.id, sa.student_id FROM student_assignments sa
       JOIN users u ON u.id = sa.student_id AND u.disabled = 0
       WHERE sa.assignment_id = ? AND sa.status IN ('not_submitted', 'revision_requested')`,
      [row.id]
    );
    const due = dueDate ? ` · hạn ${formatDueVi(dueDate)}` : "";
    notifyEach(
      waiting.map((w) => ({
        userId: w.student_id,
        payload: {
          title: "Bài tập đã được sửa",
          body: `${title}${due}`,
          url: `/student/assignments/${w.id}`,
          tag: `assignment-${row.id}`,
        },
      }))
    );
  }
  return NextResponse.json({ ok: true, title, dueDate, partOrTask });
}

/**
 * Teacher deletes an assignment given by mistake, for every student it went to.
 * If any student already has work or feedback on it, the caller must say so with
 * ?withWork=1; otherwise it gets 409 and the count, so nothing is lost unseen.
 */
export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Không có quyền xóa bài tập." }, { status: 403 });
  }
  const { id } = await context.params;
  const assignment = await queryOne<{ class_id: string }>(
    "SELECT class_id FROM assignments WHERE id = ?",
    [id]
  );
  if (!assignment) {
    return NextResponse.json({ error: "Bài tập này đã được xóa trước đó." }, { status: 404 });
  }
  if (!(await assertTeacherOwnsClass(user.id, assignment.class_id))) {
    return NextResponse.json({ error: "Bạn không quản lý lớp này." }, { status: 403 });
  }

  const work = await queryOne<{ cnt: number }>(
    `SELECT COUNT(*) as cnt FROM student_assignments sa
     WHERE sa.assignment_id = ?
       AND (sa.status <> 'not_submitted'
            OR EXISTS (SELECT 1 FROM submission_versions v WHERE v.student_assignment_id = sa.id)
            OR EXISTS (SELECT 1 FROM feedbacks f WHERE f.student_assignment_id = sa.id))`,
    [id]
  );
  const withWork = Number(work?.cnt ?? 0);
  if (withWork > 0 && new URL(req.url).searchParams.get("withWork") !== "1") {
    return NextResponse.json(
      { error: "Đã có học sinh làm bài này.", withWork },
      { status: 409 }
    );
  }

  const files = await queryAll<{ storage_key: string }>(
    `SELECT pf.storage_key FROM private_files pf
     JOIN student_assignments sa ON sa.id = pf.student_assignment_id
     WHERE sa.assignment_id = ?`,
    [id]
  );
  await execute("DELETE FROM assignments WHERE id = ?", [id]);
  await deletePrivateFiles(files.map((f) => f.storage_key)).catch(() => {});
  return NextResponse.json({ ok: true });
}
