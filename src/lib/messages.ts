import { assertStudentInClass, assertTeacherOwnsClass } from "./auth";
import { execute, queryAll, queryOne } from "./db";
import type { SessionUser } from "./types";

/** thread_id for class-wide announcements in message_reads. */
export const CLASS_THREAD = "class";
/** A student's read marker covers announcements + their private thread. */
export const STUDENT_INBOX = "inbox";
export const MAX_MESSAGE_LENGTH = 2000;

export type MessageRow = {
  id: string;
  class_id: string;
  student_id: string | null;
  sender_id: string;
  sender_name: string;
  sender_role: "teacher" | "student";
  sender_color: string;
  body: string;
  created_at: string;
  file_name: string | null;
  file_mime: string | null;
  file_size: number | null;
};

/** Images the bubble may show inline; everything else is a download chip. */
export const INLINE_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

/** Text used where only one line fits (thread list, notification). */
export function messagePreview(m: { body: string; file_name?: string | null; file_mime?: string | null }): string {
  if (m.body) return m.body;
  if (!m.file_name) return "";
  return m.file_mime?.startsWith("image/") ? "Đã gửi một ảnh" : `Đã gửi tệp ${m.file_name}`;
}

/** SQL for the same preview, for a messages row aliased m joined to message_files f. */
export const PREVIEW_SQL = `CASE WHEN m.body <> '' THEN m.body
  WHEN f.mime_type LIKE 'image/%' THEN 'Đã gửi một ảnh'
  WHEN f.original_name IS NOT NULL THEN 'Đã gửi tệp ' || f.original_name
  ELSE '' END`;

/**
 * Which thread a message goes to. Students always write into their own
 * thread; teachers name "class" or an enrolled student.
 */
export async function resolveTarget(
  user: SessionUser,
  classId: string,
  thread: string | undefined
): Promise<{ studentId: string | null } | { error: string; status: number }> {
  if (!(await canUseClass(user, classId))) {
    return { error: "Không có quyền nhắn trong lớp này.", status: 403 };
  }
  if (user.role === "student") return { studentId: user.id };
  const t = thread || CLASS_THREAD;
  if (t === CLASS_THREAD) return { studentId: null };
  const enrolled = await queryOne(
    "SELECT id FROM class_enrollments WHERE class_id = ? AND student_id = ?",
    [classId, t]
  );
  if (!enrolled) return { error: "Học sinh không ở lớp này.", status: 404 };
  return { studentId: t };
}

/** Binds an upload ticket to one class thread. */
export function uploadScope(classId: string, studentId: string | null): string {
  return `msg:${classId}:${studentId ?? CLASS_THREAD}`;
}

export async function canUseClass(user: SessionUser, classId: string): Promise<boolean> {
  if (user.role === "teacher") return assertTeacherOwnsClass(user.id, classId);
  return assertStudentInClass(user.id, classId);
}

export async function markRead(userId: string, classId: string, threadId: string): Promise<void> {
  await execute(
    `INSERT INTO message_reads (user_id, class_id, thread_id, last_read_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (user_id, class_id, thread_id) DO UPDATE SET last_read_at = excluded.last_read_at`,
    [userId, classId, threadId, new Date().toISOString()]
  );
}

const SELECT_MESSAGES = `SELECT m.id, m.class_id, m.student_id, m.sender_id, m.body, m.created_at,
         u.name AS sender_name, u.role AS sender_role, u.avatar_color AS sender_color,
         f.original_name AS file_name, f.mime_type AS file_mime, f.size_bytes AS file_size
  FROM messages m JOIN users u ON u.id = m.sender_id
  LEFT JOIN message_files f ON f.message_id = m.id`;

/** Newest 200, returned oldest-first for display. */
export async function listThread(
  classId: string,
  thread: { studentId: string | null; includeClass: boolean }
): Promise<MessageRow[]> {
  let where: string;
  let params: unknown[];
  if (thread.studentId && thread.includeClass) {
    where = "m.class_id = ? AND (m.student_id IS NULL OR m.student_id = ?)";
    params = [classId, thread.studentId];
  } else if (thread.studentId) {
    where = "m.class_id = ? AND m.student_id = ?";
    params = [classId, thread.studentId];
  } else {
    where = "m.class_id = ? AND m.student_id IS NULL";
    params = [classId];
  }
  const rows = await queryAll<MessageRow>(
    `${SELECT_MESSAGES} WHERE ${where} ORDER BY m.created_at DESC LIMIT 200`,
    params
  );
  return rows
    .map((r) => ({ ...r, file_size: r.file_size == null ? null : Number(r.file_size) }))
    .reverse();
}

export async function unreadCount(user: SessionUser): Promise<number> {
  if (user.role === "teacher") {
    const row = await queryOne<{ n: number }>(
      `SELECT COUNT(*) AS n FROM messages m
       JOIN users s ON s.id = m.sender_id AND s.role = 'student'
       LEFT JOIN message_reads r ON r.user_id = ? AND r.class_id = m.class_id AND r.thread_id = m.student_id
       WHERE m.student_id IS NOT NULL AND (r.last_read_at IS NULL OR m.created_at > r.last_read_at)`,
      [user.id]
    );
    return Number(row?.n ?? 0);
  }
  const row = await queryOne<{ n: number }>(
    `SELECT COUNT(*) AS n FROM messages m
     JOIN class_enrollments ce ON ce.class_id = m.class_id AND ce.student_id = ?
     LEFT JOIN message_reads r ON r.user_id = ? AND r.class_id = m.class_id AND r.thread_id = ?
     WHERE (m.student_id IS NULL OR m.student_id = ?) AND m.sender_id <> ?
       AND m.created_at >= ce.joined_at
       AND (r.last_read_at IS NULL OR m.created_at > r.last_read_at)`,
    [user.id, user.id, STUDENT_INBOX, user.id, user.id]
  );
  return Number(row?.n ?? 0);
}
