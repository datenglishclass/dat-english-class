import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { queryOne } from "@/lib/db";
import { createSession, verifyPassword } from "@/lib/auth";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  await ensureBootstrapped();
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Vui lòng nhập email và mật khẩu hợp lệ." },
        { status: 400 }
      );
    }

    const user = await queryOne<{
      id: string;
      email: string;
      name: string;
      role: "teacher" | "student";
      password_hash: string;
      avatar_color: string;
    }>(
      "SELECT id, email, name, role, password_hash, avatar_color FROM users WHERE lower(email) = lower(?)",
      [parsed.data.email.trim()]
    );

    if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
      return NextResponse.json(
        { error: "Email hoặc mật khẩu không chính xác." },
        { status: 401 }
      );
    }

    await createSession(user.id);
    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        avatarColor: user.avatar_color,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Không thể đăng nhập lúc này." },
      { status: 500 }
    );
  }
}
