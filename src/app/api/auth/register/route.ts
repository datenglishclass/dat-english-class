import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { LATE_JOIN_ASSIGNMENT_COLUMNS, lateJoinDocUrl } from "@/lib/assignment-doc";
import { execute, queryAll, queryOne } from "@/lib/db";
import { createSession, hashPassword } from "@/lib/auth";
import { clientIp, lockedMinutes, recordAttempt } from "@/lib/rate-limit";

const registerSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(6),
  inviteCode: z.string().optional(),
});

const COLORS = ["#38C6BD", "#FF9F38", "#4EA8DE", "#10B981", "#F59E0B", "#EC4899"];

export async function POST(req: Request) {
  await ensureBootstrapped();
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Thông tin đăng ký chưa hợp lệ (mật khẩu tối thiểu 6 ký tự)." },
        { status: 400 }
      );
    }

    const regKey = `register-ip:${clientIp(req)}`;
    const wait = await lockedMinutes([regKey]);
    if (wait > 0) {
      return NextResponse.json(
        { error: `Đã tạo quá nhiều tài khoản từ mạng này. Vui lòng thử lại sau ${wait} phút.` },
        { status: 429 }
      );
    }
    await recordAttempt(regKey, 10);

    const email = parsed.data.email.trim().toLowerCase();
    const existing = await queryOne(
      "SELECT id FROM users WHERE lower(email) = ?",
      [email]
    );
    if (existing) {
      return NextResponse.json(
        { error: "Email này đã được đăng ký." },
        { status: 409 }
      );
    }

    let joinedClass: { id: string; name: string } | undefined;
    if (parsed.data.inviteCode?.trim()) {
      joinedClass = await queryOne<{ id: string; name: string }>(
        "SELECT id, name FROM classes WHERE upper(invite_code) = upper(?)",
        [parsed.data.inviteCode.trim()]
      );
      if (!joinedClass) {
        return NextResponse.json(
          { error: "Mã mời lớp học không tồn tại. Vui lòng kiểm tra lại với giáo viên." },
          { status: 404 }
        );
      }
    }

    const userId = `stu-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const color = COLORS[Math.floor(Math.random() * COLORS.length)];

    await execute(
      "INSERT INTO users (id, email, name, role, password_hash, avatar_color, created_at) VALUES (?, ?, ?, 'student', ?, ?, ?)",
      [userId, email, parsed.data.name.trim(), hashPassword(parsed.data.password), color, now]
    );

    if (joinedClass) {
      await execute(
        "INSERT INTO class_enrollments (id, class_id, student_id, joined_at) VALUES (?, ?, ?, ?) ON CONFLICT (class_id, student_id) DO NOTHING",
        [`enr-${crypto.randomUUID().slice(0, 8)}`, joinedClass.id, userId, now]
      );

      const classAssignments = await queryAll<{ id: string; title: string; template_doc_url: string; make_copy_per_student: number }>(
        `SELECT ${LATE_JOIN_ASSIGNMENT_COLUMNS} FROM assignments WHERE class_id = ? AND student_id IS NULL`,
        [joinedClass.id]
      );
      for (const a of classAssignments) {
        await execute(
          "INSERT INTO student_assignments (id, assignment_id, student_id, class_id, status, student_doc_url, updated_at) VALUES (?, ?, ?, ?, 'not_submitted', ?, ?) ON CONFLICT (assignment_id, student_id) DO NOTHING",
          [`sa-${crypto.randomUUID().slice(0, 8)}`, a.id, userId, joinedClass.id, lateJoinDocUrl(a, parsed.data.name.trim()), now]
        );
      }
    }

    await createSession(userId);
    return NextResponse.json({
      user: {
        id: userId,
        email,
        name: parsed.data.name.trim(),
        role: "student",
        avatarColor: color,
      },
      joinedClass: joinedClass ?? null,
    });
  } catch {
    return NextResponse.json({ error: "Không thể tạo tài khoản." }, { status: 500 });
  }
}
