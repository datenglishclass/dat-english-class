import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getCurrentUser } from "@/lib/auth";
import { LATE_JOIN_ASSIGNMENT_COLUMNS, lateJoinDocUrl } from "@/lib/assignment-doc";
import { execute, queryAll, queryOne } from "@/lib/db";

const schema = z.object({
  inviteCode: z.string().min(3),
});

export async function POST(req: Request) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }
  if (user.role !== "student") {
    return NextResponse.json(
      { error: "Chỉ tài khoản học sinh mới dùng mã mời để tham gia lớp." },
      { status: 403 }
    );
  }

  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Mã mời không hợp lệ." }, { status: 400 });
  }

  const cls = await queryOne<{ id: string; name: string }>(
    "SELECT id, name FROM classes WHERE upper(invite_code) = upper(?)",
    [parsed.data.inviteCode.trim()]
  );

  if (!cls) {
    return NextResponse.json(
      { error: "Không tìm thấy lớp học với mã mời này." },
      { status: 404 }
    );
  }

  const now = new Date().toISOString();
  await execute(
    "INSERT INTO class_enrollments (id, class_id, student_id, joined_at) VALUES (?, ?, ?, ?) ON CONFLICT (class_id, student_id) DO NOTHING",
    [`enr-${crypto.randomUUID().slice(0, 8)}`, cls.id, user.id, now]
  );

  const classAssignments = await queryAll<{ id: string; title: string; template_doc_url: string; make_copy_per_student: number }>(
    `SELECT ${LATE_JOIN_ASSIGNMENT_COLUMNS} FROM assignments WHERE class_id = ? AND student_id IS NULL`,
    [cls.id]
  );
  for (const a of classAssignments) {
    await execute(
      "INSERT INTO student_assignments (id, assignment_id, student_id, class_id, status, student_doc_url, updated_at) VALUES (?, ?, ?, ?, 'not_submitted', ?, ?) ON CONFLICT (assignment_id, student_id) DO NOTHING",
      [`sa-${crypto.randomUUID().slice(0, 8)}`, a.id, user.id, cls.id, lateJoinDocUrl(a, user.name), now]
    );
  }

  return NextResponse.json({ joinedClass: cls });
}
