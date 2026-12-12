import { NextResponse } from "next/server";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { assertTeacherOwnsClass, getCurrentUser } from "@/lib/auth";
import { execute, queryAll, queryOne } from "@/lib/db";
import { deletePrivateFiles } from "@/lib/storage";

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
