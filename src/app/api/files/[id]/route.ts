import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { assertTeacherOwnsClass, getCurrentUser } from "@/lib/auth";
import { getDb, getPrivateStorageDir } from "@/lib/db";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }

  const { id } = await context.params;
  const db = getDb();
  const file = db
    .prepare(
      "SELECT id, owner_student_id, class_id, original_name, mime_type, size_bytes, storage_key FROM private_files WHERE id = ?"
    )
    .get(id) as
    | {
        id: string;
        owner_student_id: string;
        class_id: string;
        original_name: string;
        mime_type: string;
        size_bytes: number;
        storage_key: string;
      }
    | undefined;

  if (!file) {
    return NextResponse.json({ error: "Không tìm thấy tệp." }, { status: 404 });
  }

  // Strict server-side authorization: only the student owner OR the class teacher!
  const allowed =
    (user.role === "student" && file.owner_student_id === user.id) ||
    (user.role === "teacher" && assertTeacherOwnsClass(user.id, file.class_id));

  if (!allowed) {
    return NextResponse.json(
      { error: "Bạn không có quyền truy cập file ghi âm này." },
      { status: 403 }
    );
  }

  const filePath = path.join(getPrivateStorageDir(), file.storage_key);
  if (!fs.existsSync(filePath)) {
    return NextResponse.json({ error: "File không tồn tại trên lưu trữ." }, { status: 404 });
  }

  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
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
      const chunkSize = end - start + 1;
      const fd = fs.openSync(filePath, "r");
      const chunk = Buffer.alloc(chunkSize);
      fs.readSync(fd, chunk, 0, chunkSize, start);
      fs.closeSync(fd);

      return new NextResponse(chunk, {
        status: 206,
        headers: {
          "Content-Range": `bytes ${start}-${end}/${fileSize}`,
          "Accept-Ranges": "bytes",
          "Content-Length": String(chunkSize),
          "Content-Type": file.mime_type || "audio/wav",
          "Cache-Control": "private, no-store",
        },
      });
    }
  }

  const url = new URL(req.url);
  const forceDownload = url.searchParams.get("download") === "1";
  const disposition = forceDownload ? "attachment" : "inline";

  const data = fs.readFileSync(filePath);
  return new NextResponse(data, {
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
