import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { execute } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Senders can take back their own message. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  const { id } = await params;
  const res = await execute("DELETE FROM messages WHERE id = ? AND sender_id = ?", [id, user.id]);
  if (!res.changes) {
    return NextResponse.json({ error: "Không thu hồi được tin này." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
