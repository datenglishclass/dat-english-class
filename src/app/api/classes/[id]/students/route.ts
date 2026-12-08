import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { assertTeacherOwnsClass, getCurrentUser, hashPassword } from "@/lib/auth";
import { getDb } from "@/lib/db";

const addStudentSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  targetBand: z.string().optional(),
  password: z.string().min(6).optional(),
});

const COLORS = ["#38C6BD", "#FF9F38", "#4EA8DE", "#10B981", "#F59E0B", "#EC4899"];

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Không có quyền thực hiện." }, { status: 403 });
  }

  const { id: classId } = await context.params;
  if (!assertTeacherOwnsClass(user.id, classId)) {
    return NextResponse.json({ error: "Bạn không quản lý lớp này." }, { status: 403 });
  }

  const body = await req.json();
  const parsed = addStudentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Vui lòng nhập họ tên và email học sinh hợp lệ." },
      { status: 400 }
    );
  }

  const db = getDb();
  const now = new Date().toISOString();
  const email = parsed.data.email.trim().toLowerCase();

  let student = db
    .prepare("SELECT id, name, email, role FROM users WHERE lower(email) = ?")
    .get(email) as { id: string; name: string; email: string; role: string } | undefined;

  if (student && student.role !== "student") {
    return NextResponse.json(
      { error: "Email này thuộc tài khoản giáo viên." },
      { status: 400 }
    );
  }

  let createdNewAccount = false;
  if (!student) {
    const newId = `stu-${crypto.randomUUID().slice(0, 8)}`;
    const color = COLORS[Math.floor(Math.random() * COLORS.length)];
    const pwd = parsed.data.password || "demo1234";
    db.prepare(
      "INSERT INTO users (id, email, name, role, password_hash, avatar_color, created_at) VALUES (?, ?, ?, 'student', ?, ?, ?)"
    ).run(newId, email, parsed.data.name.trim(), hashPassword(pwd), color, now);
    student = { id: newId, name: parsed.data.name.trim(), email, role: "student" };
    createdNewAccount = true;
  }

  db.prepare(
    "INSERT OR IGNORE INTO class_enrollments (id, class_id, student_id, target_band, joined_at) VALUES (?, ?, ?, ?, ?)"
  ).run(
    `enr-${crypto.randomUUID().slice(0, 8)}`,
    classId,
    student.id,
    parsed.data.targetBand?.trim() || null,
    now
  );

  // Sync existing class-wide assignments
  const classAssignments = db
    .prepare("SELECT id FROM assignments WHERE class_id = ? AND student_id IS NULL")
    .all(classId) as { id: string }[];
  const insertSA = db.prepare(
    "INSERT OR IGNORE INTO student_assignments (id, assignment_id, student_id, class_id, status, updated_at) VALUES (?, ?, ?, ?, 'not_submitted', ?)"
  );
  for (const a of classAssignments) {
    insertSA.run(`sa-${crypto.randomUUID().slice(0, 8)}`, a.id, student.id, classId, now);
  }

  return NextResponse.json(
    {
      student,
      createdNewAccount,
      defaultPasswordNote: createdNewAccount
        ? parsed.data.password || "demo1234"
        : null,
    },
    { status: 201 }
  );
}
