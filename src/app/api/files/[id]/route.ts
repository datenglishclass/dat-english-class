import { NextResponse } from "next/server";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { assertTeacherOwnsClass, getCurrentUser } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { createSignedDownloadUrl, readPrivateFile } from "@/lib/storage";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }

  const { id } = await context.params;
  const file = await queryOne<{
    id: string;
    owner_student_id: string;
    class_id: string;
    original_name: string;
    mime_type: string;
    size_bytes: number;
    storage_key: string;
  }>(
    "SELECT id, owner_student_id, class_id, original_name, mime_type, size_bytes, storage_key FROM private_files WHERE id = ?",
    [id]
  );

  if (!file) {
    return NextResponse.json({ error: "Không tìm thấy tệp." }, { status: 404 });
  }

  // Strict server-side authorization: only the student owner OR the class teacher!
  const allowed =
    (user.role === "student" && file.owner_student_id === user.id) ||
    (user.role === "teacher" &&
      (await assertTeacherOwnsClass(user.id, file.class_id)));

  if (!allowed) {
    return NextResponse.json(
      { error: "Bạn không có quyền truy cập file ghi âm này." },
      { status: 403 }
    );
  }

  // On Supabase, hand out a 1-hour signed URL instead of piping bytes through
  // the function (Vercel caps responses at 4.5MB). Storage handles Range.
  const signedUrl = await createSignedDownloadUrl(
    file.storage_key,
    new URL(req.url).searchParams.get("download") === "1"
      ? file.original_name
      : undefined
  );
  if (signedUrl) {
    return NextResponse.redirect(signedUrl, {
      status: 302,
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  const data = await readPrivateFile(file.storage_key);
  if (!data) {
    return NextResponse.json(
      { error: "File không tồn tại trên lưu trữ." },
      { status: 404 }
    );
  }

  const fileSize = data.length;
  const rangeHeader = req.headers.get("range");

  if (rangeHeader) {
    const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
    if (match) {
      const start = parseInt(match[1], 10);
      const end = match[2] ? parseInt(match[2], 10) : fileSize - 1;
      if (start >= fileSize || end >= fileSize || start > end) {
        return new NextResponse(null, {
          status: 416,
          headers: { "Content-Range": `bytes */${fileSize}` },
        });
      }
      const chunk = data.subarray(start, end + 1);
      return new NextResponse(new Uint8Array(chunk), {
        status: 206,
        headers: {
          "Content-Range": `bytes ${start}-${end}/${fileSize}`,
          "Accept-Ranges": "bytes",
          "Content-Length": String(chunk.length),
          "Content-Type": file.mime_type || "audio/wav",
          "Cache-Control": "private, no-store",
        },
      });
    }
  }

  const url = new URL(req.url);
  const forceDownload = url.searchParams.get("download") === "1";
  const disposition = forceDownload ? "attachment" : "inline";

  return new NextResponse(new Uint8Array(data), {
    status: 200,
    headers: {
      "Content-Type": file.mime_type || "application/octet-stream",
      "Content-Length": String(fileSize),
      "Accept-Ranges": "bytes",
      "Content-Disposition": `${disposition}; filename*=UTF-8''${encodeURIComponent(file.original_name)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
