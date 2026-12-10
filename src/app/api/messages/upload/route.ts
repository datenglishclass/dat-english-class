import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { resolveTarget, uploadScope } from "@/lib/messages";
import { savePrivateFile } from "@/lib/storage";
import { issueUploadTicket, makeStorageKey } from "@/lib/uploads";

export const dynamic = "force-dynamic";

/** Vercel rejects request bodies over 4.5MB; direct upload handles bigger files. */
const INLINE_LIMIT = 4 * 1024 * 1024;

/** Fallback when there is no direct-upload storage (local disk). */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const classId = String(form?.get("classId") ?? "");
  const thread = form?.get("thread") ? String(form.get("thread")) : undefined;
  if (!classId || !(file instanceof File)) {
    return NextResponse.json({ error: "Yêu cầu không hợp lệ." }, { status: 400 });
  }
  if (file.size > INLINE_LIMIT) {
    return NextResponse.json({ error: "Tệp lớn hơn 4MB, không gửi được." }, { status: 400 });
  }
  const target = await resolveTarget(user, classId, thread);
  if ("error" in target) {
    return NextResponse.json({ error: target.error }, { status: target.status });
  }
  const name = file.name.slice(0, 200);
  const mimeType = (file.type || "application/octet-stream").slice(0, 120);
  const storageKey = makeStorageKey("message", name);
  await savePrivateFile(storageKey, Buffer.from(await file.arrayBuffer()), mimeType);
  return NextResponse.json({
    ticket: issueUploadTicket(
      storageKey,
      name,
      mimeType,
      uploadScope(classId, target.studentId),
      user.id,
      "message"
    ),
  });
}
