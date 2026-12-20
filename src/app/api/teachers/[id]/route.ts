import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import {
  MAIN_TEACHER_ID,
  generatePassword,
  getCurrentUser,
  hashPassword,
  isMainTeacher,
} from "@/lib/auth";
import { execute, queryOne } from "@/lib/db";
import { removeAllConnections } from "@/lib/mcp/oauth";

export const dynamic = "force-dynamic";

const schema = z.object({ action: z.enum(["reset-password", "lock", "unlock"]) });

/**
 * Main teacher resets a co-teacher's password, or locks/unlocks the account.
 * Locking (not deleting) keeps their classes, feedback and history intact.
 */
export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  const { id } = await context.params;
  if (!isMainTeacher(user)) {
    return NextResponse.json({ error: "Chỉ Thầy Đạt quản lý tài khoản thầy cô." }, { status: 403 });
  }
  if (id === MAIN_TEACHER_ID) {
    return NextResponse.json(
      { error: "Tài khoản chính đổi mật khẩu ở trang Tài khoản." },
      { status: 400 }
    );
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Yêu cầu không hợp lệ." }, { status: 400 });
  }
  const target = await queryOne("SELECT id FROM users WHERE id = ? AND role = 'teacher'", [id]);
  if (!target) {
    return NextResponse.json({ error: "Không tìm thấy thầy cô này." }, { status: 404 });
  }
  if (parsed.data.action === "reset-password") {
    const password = generatePassword();
    await execute("UPDATE users SET password_hash = ? WHERE id = ?", [hashPassword(password), id]);
    await execute("DELETE FROM sessions WHERE user_id = ?", [id]);
    await removeAllConnections(id);
    return NextResponse.json({ ok: true, password });
  }
  const lock = parsed.data.action === "lock";
  await execute("UPDATE users SET disabled = ? WHERE id = ?", [lock ? 1 : 0, id]);
  if (lock) {
    await execute("DELETE FROM sessions WHERE user_id = ?", [id]);
    await removeAllConnections(id);
  }
  return NextResponse.json({ ok: true, disabled: lock });
}

/**
 * Delete a co-teacher account created by mistake. Only allowed while the
 * account owns nothing (deleting would cascade into classes and feedback);
 * otherwise lock it instead.
 */
export async function DELETE(_req: Request, context: { params: Promise<{ id: string }> }) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  const { id } = await context.params;
  if (!isMainTeacher(user) || id === MAIN_TEACHER_ID) {
    return NextResponse.json({ error: "Không xóa được tài khoản này." }, { status: 403 });
  }
  const used = await queryOne(
    `SELECT 1 AS x FROM classes WHERE teacher_id = ?
     UNION ALL SELECT 1 FROM curriculums WHERE teacher_id = ?
     UNION ALL SELECT 1 FROM feedbacks WHERE teacher_id = ?
     UNION ALL SELECT 1 FROM assignments WHERE created_by = ?
     UNION ALL SELECT 1 FROM submission_versions WHERE created_by = ?
     LIMIT 1`,
    [id, id, id, id, id]
  );
  if (used) {
    return NextResponse.json(
      { error: "Thầy/cô này đã có lớp hoặc bài chấm, nên chỉ khóa được, không xóa được." },
      { status: 409 }
    );
  }
  await execute("DELETE FROM users WHERE id = ? AND role = 'teacher'", [id]);
  return NextResponse.json({ ok: true });
}
