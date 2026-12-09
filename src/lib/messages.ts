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
};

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
         u.name AS sender_name, u.role AS sender_role, u.avatar_color AS sender_color
  FROM messages m JOIN users u ON u.id = m.sender_id`;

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
  return rows.reverse();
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
