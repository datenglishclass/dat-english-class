import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getAuthorizedStudentAssignment, getCurrentUser } from "@/lib/auth";
import { createDirectUploadUrl } from "@/lib/storage";
import {
  MAX_UPLOAD_BYTES,
  issueUploadTicket,
  makeStorageKey,
} from "@/lib/uploads";

const schema = z.object({
  purpose: z.enum(["submission", "feedback"]),
  fileName: z.string().max(200).default(""),
  mimeType: z.string().max(120).default(""),
  size: z.number().int().nonnegative(),
});

/**
 * Step 1 of an upload. In Supabase mode returns a signed URL the browser PUTs
 * the file to (bypassing Vercel's 4.5MB body limit) plus a ticket to send with
 * the submission/feedback. Locally returns mode "inline": send the file itself.
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Yêu cầu không hợp lệ." }, { status: 400 });
  }
  const { purpose, fileName, mimeType, size } = parsed.data;

  const { id: studentAssignmentId } = await context.params;
  const authRow = await getAuthorizedStudentAssignment(user, studentAssignmentId);
  if (!authRow || (purpose === "feedback" && user.role !== "teacher")) {
    return NextResponse.json(
      { error: "Bạn không có quyền tải tệp cho mục này." },
      { status: 403 }
    );
  }
  if (size > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: "Tệp vượt quá giới hạn 25MB." },
      { status: 400 }
    );
  }

  const storageKey = makeStorageKey(purpose, fileName);
  const signedUrl = await createDirectUploadUrl(storageKey);
  if (!signedUrl) {
    return NextResponse.json({ mode: "inline" });
  }
  const contentType = mimeType || "application/octet-stream";
  return NextResponse.json({
    mode: "direct",
    signedUrl,
    contentType,
    ticket: issueUploadTicket(
      storageKey,
      fileName,
      contentType,
      studentAssignmentId,
      user.id,
      purpose
    ),
  });
}
