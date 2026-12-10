import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { resolveTarget, uploadScope } from "@/lib/messages";
import { createDirectUploadUrl } from "@/lib/storage";
import { MAX_UPLOAD_BYTES, issueUploadTicket, makeStorageKey } from "@/lib/uploads";

export const dynamic = "force-dynamic";

const schema = z.object({
  classId: z.string().min(1),
  thread: z.string().min(1).optional(),
  fileName: z.string().max(200).default(""),
  mimeType: z.string().max(120).default(""),
  size: z.number().int().nonnegative(),
});

/**
 * Step 1 of attaching a file to a message. With R2 the browser PUTs the file
 * straight to storage and sends the ticket with the message; without it the
 * answer is mode "inline" and the file goes to /api/messages/upload.
 */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Yêu cầu không hợp lệ." }, { status: 400 });
  }
  const { classId, thread, fileName, mimeType, size } = parsed.data;
  if (size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: "Tệp lớn hơn 25MB, không gửi được." }, { status: 400 });
  }
  const target = await resolveTarget(user, classId, thread);
  if ("error" in target) {
    return NextResponse.json({ error: target.error }, { status: target.status });
  }

  const storageKey = makeStorageKey("message", fileName);
  const signedUrl = await createDirectUploadUrl(storageKey);
  if (!signedUrl) return NextResponse.json({ mode: "inline" });
  const contentType = mimeType || "application/octet-stream";
  return NextResponse.json({
    mode: "direct",
    signedUrl,
    contentType,
    ticket: issueUploadTicket(
      storageKey,
      fileName,
      contentType,
      uploadScope(classId, target.studentId),
      user.id,
      "message"
    ),
  });
}
