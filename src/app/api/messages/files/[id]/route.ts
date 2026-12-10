import { NextResponse } from "next/server";
import { assertStudentInClass, assertTeacherOwnsClass, getCurrentUser } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { INLINE_IMAGE_TYPES } from "@/lib/messages";
import { createSignedDownloadUrl, readPrivateFile } from "@/lib/storage";

export const dynamic = "force-dynamic";

/**
 * The file attached to message [id]. Teachers of the class can open any;
 * a student only files in announcements or their own thread.
 * Safe images open inline; anything else always downloads.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  const { id } = await params;
  const row = await queryOne<{
    class_id: string;
    student_id: string | null;
    original_name: string;
    mime_type: string;
    storage_key: string;
  }>(
    `SELECT m.class_id, m.student_id, f.original_name, f.mime_type, f.storage_key
     FROM message_files f JOIN messages m ON m.id = f.message_id WHERE f.message_id = ?`,
    [id]
  );
  if (!row) return NextResponse.json({ error: "Không tìm thấy tệp." }, { status: 404 });

  const allowed =
    user.role === "teacher"
      ? await assertTeacherOwnsClass(user.id, row.class_id)
      : (row.student_id === null || row.student_id === user.id) &&
        (await assertStudentInClass(user.id, row.class_id));
  if (!allowed) {
    return NextResponse.json({ error: "Bạn không có quyền mở tệp này." }, { status: 403 });
  }

  const inline =
    INLINE_IMAGE_TYPES.includes(row.mime_type) &&
    new URL(req.url).searchParams.get("download") !== "1";

  const signed = await createSignedDownloadUrl(row.storage_key, inline ? undefined : row.original_name);
  if (signed) {
    return NextResponse.redirect(signed, {
      status: 302,
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  const data = await readPrivateFile(row.storage_key);
  if (!data) return NextResponse.json({ error: "Tệp không còn trên kho lưu trữ." }, { status: 404 });
  return new NextResponse(new Uint8Array(data), {
    headers: {
      "Content-Type": inline ? row.mime_type : "application/octet-stream",
      "Content-Length": String(data.length),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(row.original_name)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
