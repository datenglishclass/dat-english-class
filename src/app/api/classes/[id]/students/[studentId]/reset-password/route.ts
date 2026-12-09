import { NextResponse } from "next/server";
import { ensureBootstrapped } from "@/lib/bootstrap";
import {
  assertStudentInClass,
  assertTeacherOwnsClass,
  generatePassword,
  getCurrentUser,
  hashPassword,
} from "@/lib/auth";
import { execute, queryOne } from "@/lib/db";

/** Teacher gives a student in their class a new random password. */
export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string; studentId: string }> }
) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  const { id: classId, studentId } = await context.params;
  if (
    !user ||
    user.role !== "teacher" ||
    !(await assertTeacherOwnsClass(user.id, classId)) ||
    !(await assertStudentInClass(studentId, classId))
  ) {
    return NextResponse.json(
      { error: "Bạn không có quyền đặt lại mật khẩu cho học sinh này." },
      { status: 403 }
    );
  }
  const student = await queryOne<{ email: string; role: string }>(
    "SELECT email, role FROM users WHERE id = ?",
    [studentId]
  );
  if (!student || student.role !== "student") {
    return NextResponse.json({ error: "Không tìm thấy học sinh." }, { status: 404 });
  }

  const password = generatePassword();
  await execute("UPDATE users SET password_hash = ? WHERE id = ?", [
    hashPassword(password),
    studentId,
  ]);
  await execute("DELETE FROM sessions WHERE user_id = ?", [studentId]);
  return NextResponse.json({ email: student.email, password });
}
