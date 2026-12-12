import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { assertTeacherOwnsClass, getCurrentUser } from "@/lib/auth";
import { notifyEach } from "@/lib/push";
import { formatDueVi } from "@/lib/reminders";
import { execute, queryAll, queryOne } from "@/lib/db";
import { deletePrivateFiles } from "@/lib/storage";

const patchSchema = z.object({
  title: z.string().trim().min(2).max(200),
  prompt: z.string().trim().min(3),
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  notify: z.boolean().default(false),
});

type AssignmentRow = {
  id: string;
  class_id: string;
  title: string;
  prompt: string;
  due_date: string | null;
};

async function loadForTeacher(id: string): Promise<AssignmentRow | NextResponse> {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Không có quyền sửa bài tập." }, { status: 403 });
  }
  const row = await queryOne<AssignmentRow>(
    "SELECT id, class_id, title, prompt, due_date FROM assignments WHERE id = ?",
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
  });
}

/** Fix the title, prompt or deadline. Submissions and feedback are untouched. */
export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const row = await loadForTeacher((await context.params).id);
  if (row instanceof NextResponse) return row;
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Cần có tiêu đề, đề bài và hạn nộp đúng dạng ngày." },
      { status: 400 }
    );
  }
  const { title, prompt, dueDate, notify } = parsed.data;
  await execute("UPDATE assignments SET title = ?, prompt = ?, due_date = ? WHERE id = ?", [
    title,
    prompt,
    dueDate,
    row.id,
  ]);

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
  return NextResponse.json({ ok: true, title, dueDate });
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
