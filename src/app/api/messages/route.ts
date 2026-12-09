import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { execute, queryAll, queryOne } from "@/lib/db";
import {
  CLASS_THREAD,
  MAX_MESSAGE_LENGTH,
  STUDENT_INBOX,
  canUseClass,
  listThread,
  markRead,
} from "@/lib/messages";
import { activeTeacherIds, notifyUsers } from "@/lib/push";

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
  body: z.string().trim().min(1, "Tin nhắn trống.").max(MAX_MESSAGE_LENGTH, "Tin nhắn quá dài."),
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
  const { classId, body } = parsed.data;
  if (!(await canUseClass(user, classId))) {
    return NextResponse.json({ error: "Không có quyền nhắn trong lớp này." }, { status: 403 });
  }
  const cls = await queryOne<{ name: string }>("SELECT name FROM classes WHERE id = ?", [classId]);

  let studentId: string | null;
  if (user.role === "student") {
    studentId = user.id;
  } else {
    const thread = parsed.data.thread || CLASS_THREAD;
    studentId = thread === CLASS_THREAD ? null : thread;
    if (studentId) {
      const enrolled = await queryOne(
        "SELECT id FROM class_enrollments WHERE class_id = ? AND student_id = ?",
        [classId, studentId]
      );
      if (!enrolled) {
        return NextResponse.json({ error: "Học sinh không ở lớp này." }, { status: 404 });
      }
    }
  }

  const id = `msg-${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  await execute(
    "INSERT INTO messages (id, class_id, student_id, sender_id, body, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    [id, classId, studentId, user.id, body, now]
  );
  // Sending also means you've seen the thread up to now.
  await markRead(
    user.id,
    classId,
    user.role === "student" ? STUDENT_INBOX : studentId ?? CLASS_THREAD
  );

  const className = cls?.name || "Lớp học";
  if (user.role === "student") {
    notifyUsers(await activeTeacherIds(), {
      title: `${user.name} · ${className}`,
      body,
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
      body,
      url: `/student/messages?class=${encodeURIComponent(classId)}`,
      tag: `msg-${classId}`,
    });
  }

  return NextResponse.json(
    {
      message: {
        id,
        class_id: classId,
        student_id: studentId,
        sender_id: user.id,
        sender_name: user.name,
        sender_role: user.role,
        sender_color: user.avatarColor,
        body,
        created_at: now,
      },
    },
    { status: 201 }
  );
}
