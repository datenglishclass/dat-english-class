import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import {
  assertTeacherOwnsClass,
  generatePassword,
  getCurrentUser,
  hashPassword,
} from "@/lib/auth";
import { LATE_JOIN_ASSIGNMENT_COLUMNS, lateJoinDocUrl } from "@/lib/assignment-doc";
import { execute, queryAll, queryOne } from "@/lib/db";
import { isDemoMode } from "@/lib/mode";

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
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Không có quyền thực hiện." }, { status: 403 });
  }

  const { id: classId } = await context.params;
  if (!(await assertTeacherOwnsClass(user.id, classId))) {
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

  const now = new Date().toISOString();
  const email = parsed.data.email.trim().toLowerCase();

  let student = await queryOne<{
    id: string;
    name: string;
    email: string;
    role: string;
  }>("SELECT id, name, email, role FROM users WHERE lower(email) = ?", [email]);

  if (student && student.role !== "student") {
    return NextResponse.json(
      { error: "Email này thuộc tài khoản giáo viên." },
      { status: 400 }
    );
  }

  let createdNewAccount = false;
  let generatedPassword: string | null = null;
  if (!student) {
    const newId = `stu-${crypto.randomUUID().slice(0, 8)}`;
    const color = COLORS[Math.floor(Math.random() * COLORS.length)];
    const pwd =
      parsed.data.password || (isDemoMode() ? "demo1234" : generatePassword());
    generatedPassword = pwd;
    await execute(
      "INSERT INTO users (id, email, name, role, password_hash, avatar_color, created_at) VALUES (?, ?, ?, 'student', ?, ?, ?)",
      [newId, email, parsed.data.name.trim(), hashPassword(pwd), color, now]
    );
    student = {
      id: newId,
      name: parsed.data.name.trim(),
      email,
      role: "student",
    };
    createdNewAccount = true;
  }

  await execute(
    "INSERT INTO class_enrollments (id, class_id, student_id, target_band, joined_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (class_id, student_id) DO NOTHING",
    [
      `enr-${crypto.randomUUID().slice(0, 8)}`,
      classId,
      student.id,
      parsed.data.targetBand?.trim() || null,
      now,
    ]
  );

  const classAssignments = await queryAll<{ id: string; title: string; template_doc_url: string; make_copy_per_student: number }>(
    `SELECT ${LATE_JOIN_ASSIGNMENT_COLUMNS} FROM assignments WHERE class_id = ? AND student_id IS NULL`,
    [classId]
  );
  for (const a of classAssignments) {
    await execute(
      "INSERT INTO student_assignments (id, assignment_id, student_id, class_id, status, student_doc_url, updated_at) VALUES (?, ?, ?, ?, 'not_submitted', ?, ?) ON CONFLICT (assignment_id, student_id) DO NOTHING",
      [`sa-${crypto.randomUUID().slice(0, 8)}`, a.id, student.id, classId, lateJoinDocUrl(a, student.name), now]
    );
  }

  return NextResponse.json(
    {
      student,
      createdNewAccount,
      defaultPasswordNote: createdNewAccount ? generatedPassword : null,
    },
    { status: 201 }
  );
}
