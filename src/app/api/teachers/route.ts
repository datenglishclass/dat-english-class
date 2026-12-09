import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { generatePassword, getCurrentUser, hashPassword, isMainTeacher } from "@/lib/auth";
import { execute, queryAll, queryOne } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Main teacher lists all teacher accounts. */
export async function GET() {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!isMainTeacher(user)) {
    return NextResponse.json({ error: "Chỉ Thầy Đạt quản lý tài khoản thầy cô." }, { status: 403 });
  }
  const teachers = await queryAll<{
    id: string;
    name: string;
    email: string;
    disabled: number;
    created_at: string;
  }>(
    "SELECT id, name, email, disabled, created_at FROM users WHERE role = 'teacher' ORDER BY created_at ASC"
  );
  return NextResponse.json({
    teachers: teachers.map((t) => ({
      id: t.id,
      name: t.name,
      email: t.email,
      disabled: Number(t.disabled) === 1,
      isMain: t.id === user!.id,
      createdAt: t.created_at,
    })),
  });
}

const createSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email(),
});

/** Main teacher adds a co-teacher; the password is shown once. */
export async function POST(req: Request) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!isMainTeacher(user)) {
    return NextResponse.json({ error: "Chỉ Thầy Đạt thêm được thầy cô." }, { status: 403 });
  }
  const parsed = createSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Cần nhập tên và email hợp lệ." }, { status: 400 });
  }
  const { name, email } = parsed.data;
  const existing = await queryOne("SELECT id FROM users WHERE lower(email) = lower(?)", [email]);
  if (existing) {
    return NextResponse.json({ error: "Email này đã có tài khoản trên web." }, { status: 409 });
  }
  const id = `teacher-${randomUUID().slice(0, 8)}`;
  const password = generatePassword();
  await execute(
    "INSERT INTO users (id, email, name, role, password_hash, avatar_color, created_at) VALUES (?, ?, ?, 'teacher', ?, ?, ?)",
    [id, email, name, hashPassword(password), "#256fe5", new Date().toISOString()]
  );
  return NextResponse.json({ teacher: { id, name, email }, password }, { status: 201 });
}
