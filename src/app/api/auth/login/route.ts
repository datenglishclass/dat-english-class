import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { queryOne } from "@/lib/db";
import { createSession, verifyPassword } from "@/lib/auth";
import { clearAttempts, clientIp, lockedMinutes, recordAttempt } from "@/lib/rate-limit";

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

    const emailKey = `login:${parsed.data.email.trim().toLowerCase()}`;
    const ipKey = `login-ip:${clientIp(req)}`;
    const wait = await lockedMinutes([emailKey, ipKey]);
    if (wait > 0) {
      return NextResponse.json(
        { error: `Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau ${wait} phút.` },
        { status: 429 }
      );
    }

    const user = await queryOne<{
      id: string;
      email: string;
      name: string;
      role: "teacher" | "student";
      password_hash: string;
      avatar_color: string;
      disabled: number;
    }>(
      "SELECT id, email, name, role, password_hash, avatar_color, disabled FROM users WHERE lower(email) = lower(?)",
      [parsed.data.email.trim()]
    );

    if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
      await recordAttempt(emailKey, 5);
      await recordAttempt(ipKey, 30);
      return NextResponse.json(
        { error: "Email hoặc mật khẩu không chính xác." },
        { status: 401 }
      );
    }

    if (Number(user.disabled) === 1) {
      return NextResponse.json(
        { error: "Tài khoản này đã bị khóa. Liên hệ Thầy Đạt để mở lại." },
        { status: 403 }
      );
    }

    await clearAttempts(emailKey);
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
