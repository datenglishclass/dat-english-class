import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { execute, queryAll, queryOne } from "@/lib/db";
import {
  CLASS_THREAD,
  MAX_MESSAGE_LENGTH,
  STUDENT_INBOX,
  type MessageRow,
  canUseClass,
  listThread,
  markRead,
  messagePreview,
  resolveTarget,
  uploadScope,
} from "@/lib/messages";
import { activeTeacherIds, notifyUsers } from "@/lib/push";
import { type ResolvedUpload, resolveUploadTicket } from "@/lib/uploads";

export const dynamic = "force-dynamic";

/**
 * Teacher: ?classId=&thread=class|<studentId>
 * Student: ?classId=  (announcements + their own thread)
 * Reading a thread marks it read.
 */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  const params = new URL(req.url).searchParams;
  const classId = params.get("classId") || "";
  if (!classId || !(await canUseClass(user, classId))) {
    return NextResponse.json({ error: "Không có quyền xem lớp này." }, { status: 403 });
  }

  if (user.role === "student") {
    const messages = await listThread(classId, { studentId: user.id, includeClass: true });
    await markRead(user.id, classId, STUDENT_INBOX);
    return NextResponse.json({ messages });
  }

  const thread = params.get("thread") || CLASS_THREAD;
  if (thread !== CLASS_THREAD) {
    const enrolled = await queryOne(
      "SELECT id FROM class_enrollments WHERE class_id = ? AND student_id = ?",
      [classId, thread]
    );
    if (!enrolled) {
      return NextResponse.json({ error: "Học sinh không ở lớp này." }, { status: 404 });
    }
  }
  const messages = await listThread(classId, {
    studentId: thread === CLASS_THREAD ? null : thread,
    includeClass: false,
  });
  await markRead(user.id, classId, thread);
  return NextResponse.json({ messages });
}

const sendSchema = z.object({
  classId: z.string().min(1),
  /** Teachers only: "class" for everyone, or a student id. */
  thread: z.string().min(1).optional(),
  body: z.string().trim().max(MAX_MESSAGE_LENGTH, "Tin nhắn quá dài.").default(""),
  /** Ticket from /api/messages/upload-url or /api/messages/upload. */
  file: z.string().max(2000).optional(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  const parsed = sendSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." },
      { status: 400 }
    );
  }
  const { classId, body, file } = parsed.data;
  if (!body && !file) {
    return NextResponse.json({ error: "Tin nhắn trống." }, { status: 400 });
  }
  const target = await resolveTarget(user, classId, parsed.data.thread);
  if ("error" in target) {
    return NextResponse.json({ error: target.error }, { status: target.status });
  }
  const { studentId } = target;

  let upload: ResolvedUpload | null = null;
  if (file) {
    const r = await resolveUploadTicket(file, uploadScope(classId, studentId), user.id, "message");
    if ("error" in r) return NextResponse.json({ error: r.error }, { status: 400 });
    upload = r;
  }

  const cls = await queryOne<{ name: string }>("SELECT name FROM classes WHERE id = ?", [classId]);
  const id = `msg-${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  await execute(
    "INSERT INTO messages (id, class_id, student_id, sender_id, body, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    [id, classId, studentId, user.id, body, now]
  );
  if (upload) {
    await execute(
      `INSERT INTO message_files (message_id, class_id, original_name, mime_type, size_bytes, storage_key, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, classId, upload.name, upload.mimeType, upload.size, upload.storageKey, now]
    );
  }
  // Sending also means you've seen the thread up to now.
  await markRead(
    user.id,
    classId,
    user.role === "student" ? STUDENT_INBOX : studentId ?? CLASS_THREAD
  );

  const preview = messagePreview({
    body,
    file_name: upload?.name ?? null,
    file_mime: upload?.mimeType ?? null,
  });
  const className = cls?.name || "Lớp học";
  if (user.role === "student") {
    notifyUsers(await activeTeacherIds(), {
      title: `${user.name} · ${className}`,
      body: preview,
      url: `/teacher/messages?class=${encodeURIComponent(classId)}&s=${encodeURIComponent(user.id)}`,
      tag: `msg-${classId}-${user.id}`,
    });
  } else {
    const recipients = studentId
      ? [studentId]
      : (
          await queryAll<{ student_id: string }>(
            "SELECT student_id FROM class_enrollments WHERE class_id = ?",
            [classId]
          )
        ).map((r) => r.student_id);
    notifyUsers(recipients, {
      title: studentId ? `${user.name} nhắn cho bạn` : `${user.name} · ${className}`,
      body: preview,
      url: `/student/messages?class=${encodeURIComponent(classId)}`,
      tag: `msg-${classId}`,
    });
  }

  const message: MessageRow = {
    id,
    class_id: classId,
    student_id: studentId,
    sender_id: user.id,
    sender_name: user.name,
    sender_role: user.role,
    sender_color: user.avatarColor,
    body,
    created_at: now,
    file_name: upload?.name ?? null,
    file_mime: upload?.mimeType ?? null,
    file_size: upload?.size ?? null,
  };
  return NextResponse.json({ message }, { status: 201 });
}
