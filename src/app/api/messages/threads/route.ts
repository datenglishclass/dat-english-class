import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { queryAll, queryOne } from "@/lib/db";
import { PREVIEW_SQL, STUDENT_INBOX, canUseClass } from "@/lib/messages";

export const dynamic = "force-dynamic";

type ClassItem = { id: string; name: string; unread: number };

/** Class picker + (for teachers) the list of student threads in one class. */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  const wanted = new URL(req.url).searchParams.get("classId");

  if (user.role === "student") {
    const classes = await queryAll<ClassItem>(
      `SELECT c.id, c.name,
         (SELECT COUNT(*) FROM messages m
          LEFT JOIN message_reads r ON r.user_id = ? AND r.class_id = m.class_id AND r.thread_id = ?
          WHERE m.class_id = c.id AND (m.student_id IS NULL OR m.student_id = ?) AND m.sender_id <> ?
            AND m.created_at >= ce.joined_at
            AND (r.last_read_at IS NULL OR m.created_at > r.last_read_at)) AS unread
       FROM class_enrollments ce JOIN classes c ON c.id = ce.class_id
       WHERE ce.student_id = ?
       ORDER BY ce.joined_at DESC`,
      [user.id, STUDENT_INBOX, user.id, user.id, user.id]
    );
    return NextResponse.json({ classes: classes.map(numberify) });
  }

  const classes = await queryAll<ClassItem>(
    `SELECT c.id, c.name,
       (SELECT COUNT(*) FROM messages m
        JOIN users s ON s.id = m.sender_id AND s.role = 'student'
        LEFT JOIN message_reads r ON r.user_id = ? AND r.class_id = m.class_id AND r.thread_id = m.student_id
        WHERE m.class_id = c.id AND m.student_id IS NOT NULL
          AND (r.last_read_at IS NULL OR m.created_at > r.last_read_at)) AS unread
     FROM classes c
     WHERE EXISTS (SELECT 1 FROM users tu WHERE tu.id = ? AND tu.role = 'teacher' AND tu.disabled = 0)
     ORDER BY c.created_at DESC`,
    [user.id, user.id]
  );
  const classId =
    wanted && classes.some((c) => c.id === wanted) ? wanted : classes[0]?.id ?? null;
  if (!classId || !(await canUseClass(user, classId))) {
    return NextResponse.json({ classes: classes.map(numberify), classId: null, students: [], announcement: null });
  }

  const students = await queryAll<{
    id: string;
    name: string;
    avatar_color: string;
    last_body: string | null;
    last_at: string | null;
    last_sender: string | null;
    unread: number;
  }>(
    `SELECT u.id, u.name, u.avatar_color,
       (SELECT ${PREVIEW_SQL} FROM messages m LEFT JOIN message_files f ON f.message_id = m.id WHERE m.class_id = ? AND m.student_id = u.id ORDER BY m.created_at DESC LIMIT 1) AS last_body,
       (SELECT m.created_at FROM messages m WHERE m.class_id = ? AND m.student_id = u.id ORDER BY m.created_at DESC LIMIT 1) AS last_at,
       (SELECT m.sender_id FROM messages m WHERE m.class_id = ? AND m.student_id = u.id ORDER BY m.created_at DESC LIMIT 1) AS last_sender,
       (SELECT COUNT(*) FROM messages m
        LEFT JOIN message_reads r ON r.user_id = ? AND r.class_id = m.class_id AND r.thread_id = m.student_id
        WHERE m.class_id = ? AND m.student_id = u.id AND m.sender_id = u.id
          AND (r.last_read_at IS NULL OR m.created_at > r.last_read_at)) AS unread
     FROM class_enrollments ce JOIN users u ON u.id = ce.student_id
     WHERE ce.class_id = ?`,
    [classId, classId, classId, user.id, classId, classId]
  );
  students.sort((a, b) => {
    const ua = Number(a.unread) > 0 ? 1 : 0;
    const ub = Number(b.unread) > 0 ? 1 : 0;
    if (ua !== ub) return ub - ua;
    if (a.last_at && b.last_at) return b.last_at.localeCompare(a.last_at);
    if (a.last_at || b.last_at) return a.last_at ? -1 : 1;
    return a.name.localeCompare(b.name, "vi");
  });

  const announcement = await queryOne<{ body: string; created_at: string }>(
    `SELECT ${PREVIEW_SQL} AS body, m.created_at FROM messages m LEFT JOIN message_files f ON f.message_id = m.id
     WHERE m.class_id = ? AND m.student_id IS NULL ORDER BY m.created_at DESC LIMIT 1`,
    [classId]
  );

  return NextResponse.json({
    classes: classes.map(numberify),
    classId,
    announcement: announcement ?? null,
    students: students.map((s) => ({
      id: s.id,
      name: s.name,
      avatarColor: s.avatar_color,
      lastBody: s.last_body,
      lastAt: s.last_at,
      lastFromStudent: s.last_sender === s.id,
      unread: Number(s.unread ?? 0),
    })),
  });
}

function numberify(c: ClassItem): ClassItem {
  return { ...c, unread: Number(c.unread ?? 0) };
}
