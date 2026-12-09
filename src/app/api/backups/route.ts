import { NextResponse } from "next/server";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getCurrentUser, isMainTeacher } from "@/lib/auth";
import { BACKUP_PREFIX, listBackups, runBackup } from "@/lib/backup";
import { createSignedDownloadUrl } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Main teacher: list backups (newest first), or ?download=<key> for a link. */
export async function GET(req: Request) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!isMainTeacher(user)) {
    return NextResponse.json({ error: "Chỉ Thầy Đạt xem được bản sao lưu." }, { status: 403 });
  }
  const key = new URL(req.url).searchParams.get("download");
  if (key) {
    if (!key.startsWith(BACKUP_PREFIX) || key.includes("..")) {
      return NextResponse.json({ error: "Tên tệp không hợp lệ." }, { status: 400 });
    }
    const url = await createSignedDownloadUrl(key, key.slice(BACKUP_PREFIX.length));
    if (!url) return NextResponse.json({ error: "Không tạo được link tải." }, { status: 500 });
    return NextResponse.redirect(url, 302);
  }
  return NextResponse.json({ backups: await listBackups() });
}

/** Main teacher: back up right now. */
export async function POST() {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!isMainTeacher(user)) {
    return NextResponse.json({ error: "Chỉ Thầy Đạt sao lưu được." }, { status: 403 });
  }
  const result = await runBackup();
  return NextResponse.json(result, { status: 201 });
}
