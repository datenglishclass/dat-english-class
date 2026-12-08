import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getDb } from "@/lib/db";
import { createSession, hashPassword } from "@/lib/auth";

const registerSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(6),
  inviteCode: z.string().optional(),
});

const COLORS = ["#38C6BD", "#FF9F38", "#4EA8DE", "#10B981", "#F59E0B", "#EC4899"];

export async function POST(req: Request) {
  ensureBootstrapped();
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Thông tin đăng ký chưa hợp lệ (mật khẩu tối thiểu 6 ký tự)." },
        { status: 400 }
      );
    }

    const db = getDb();
    const email = parsed.data.email.trim().toLowerCase();
    const existing = db
      .prepare("SELECT id FROM users WHERE lower(email) = ?")
      .get(email);
    if (existing) {
      return NextResponse.json(
        { error: "Email này đã được đăng ký." },
        { status: 409 }
      );
    }

    let joinedClass: { id: string; name: string } | undefined;
    if (parsed.data.inviteCode?.trim()) {
      joinedClass = db
        .prepare("SELECT id, name FROM classes WHERE upper(invite_code) = upper(?)")
        .get(parsed.data.inviteCode.trim()) as { id: string; name: string } | undefined;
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

    db.prepare(
      "INSERT INTO users (id, email, name, role, password_hash, avatar_color, created_at) VALUES (?, ?, ?, 'student', ?, ?, ?)"
    ).run(userId, email, parsed.data.name.trim(), hashPassword(parsed.data.password), color, now);

    if (joinedClass) {
      db.prepare(
        "INSERT OR IGNORE INTO class_enrollments (id, class_id, student_id, joined_at) VALUES (?, ?, ?, ?)"
      ).run(`enr-${crypto.randomUUID().slice(0, 8)}`, joinedClass.id, userId, now);

      // Attach existing class-wide assignments
      const classAssignments = db
        .prepare("SELECT id FROM assignments WHERE class_id = ? AND student_id IS NULL")
        .all(joinedClass.id) as { id: string }[];
      const insertSA = db.prepare(
        "INSERT OR IGNORE INTO student_assignments (id, assignment_id, student_id, class_id, status, updated_at) VALUES (?, ?, ?, ?, 'not_submitted', ?)"
      );
      for (const a of classAssignments) {
        insertSA.run(`sa-${crypto.randomUUID().slice(0, 8)}`, a.id, userId, joinedClass.id, now);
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
