import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

const schema = z.object({
  inviteCode: z.string().min(3),
});

export async function POST(req: Request) {
  ensureBootstrapped();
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

  const db = getDb();
  const cls = db
    .prepare("SELECT id, name FROM classes WHERE upper(invite_code) = upper(?)")
    .get(parsed.data.inviteCode.trim()) as { id: string; name: string } | undefined;

  if (!cls) {
    return NextResponse.json(
      { error: "Không tìm thấy lớp học với mã mời này." },
      { status: 404 }
    );
  }

  const now = new Date().toISOString();
  db.prepare(
    "INSERT OR IGNORE INTO class_enrollments (id, class_id, student_id, joined_at) VALUES (?, ?, ?, ?)"
  ).run(`enr-${crypto.randomUUID().slice(0, 8)}`, cls.id, user.id, now);

  // Sync existing class-wide assignments for this student
  const classAssignments = db
    .prepare("SELECT id FROM assignments WHERE class_id = ? AND student_id IS NULL")
    .all(cls.id) as { id: string }[];
  const insertSA = db.prepare(
    "INSERT OR IGNORE INTO student_assignments (id, assignment_id, student_id, class_id, status, updated_at) VALUES (?, ?, ?, ?, 'not_submitted', ?)"
  );
  for (const a of classAssignments) {
    insertSA.run(`sa-${crypto.randomUUID().slice(0, 8)}`, a.id, user.id, cls.id, now);
  }

  return NextResponse.json({ joinedClass: cls });
}
