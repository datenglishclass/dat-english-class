import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { execute, queryOne } from "@/lib/db";
import { deletePrivateFile } from "@/lib/storage";

export const dynamic = "force-dynamic";

/** Senders can take back their own message. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  const { id } = await params;
  const file = await queryOne<{ storage_key: string }>(
    `SELECT f.storage_key FROM message_files f JOIN messages m ON m.id = f.message_id
     WHERE f.message_id = ? AND m.sender_id = ?`,
    [id, user.id]
  );
  const res = await execute("DELETE FROM messages WHERE id = ? AND sender_id = ?", [id, user.id]);
  if (!res.changes) {
    return NextResponse.json({ error: "Không thu hồi được tin này." }, { status: 404 });
  }
  if (file) await deletePrivateFile(file.storage_key).catch(() => {});
  return NextResponse.json({ ok: true });
}
