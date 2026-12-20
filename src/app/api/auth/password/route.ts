import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { execute, queryOne } from "@/lib/db";
import { getCurrentUser, hashPassword, verifyPassword } from "@/lib/auth";
import { removeAllConnections } from "@/lib/mcp/oauth";

const schema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(200),
});

/** Change your own password; signs out your other devices. */
export async function POST(req: Request) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Mật khẩu mới cần tối thiểu 8 ký tự." },
      { status: 400 }
    );
  }
  const row = await queryOne<{ password_hash: string }>(
    "SELECT password_hash FROM users WHERE id = ?",
    [user.id]
  );
  if (!row || !verifyPassword(parsed.data.currentPassword, row.password_hash)) {
    return NextResponse.json(
      { error: "Mật khẩu hiện tại không đúng." },
      { status: 400 }
    );
  }
  await execute("UPDATE users SET password_hash = ? WHERE id = ?", [
    hashPassword(parsed.data.newPassword),
    user.id,
  ]);

  // Keep this device signed in, sign out every other session.
  const cookie = (await cookies()).get("dat_session")?.value ?? "";
  const currentToken = cookie.slice(0, Math.max(0, cookie.lastIndexOf(".")));
  await execute("DELETE FROM sessions WHERE user_id = ? AND token <> ?", [
    user.id,
    currentToken,
  ]);
  await removeAllConnections(user.id);
  return NextResponse.json({ ok: true });
}
