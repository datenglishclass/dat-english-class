import { execute, queryAll } from "./db";
import { isPushConfigured, sendPushNow } from "./push";

const TZ = "Asia/Ho_Chi_Minh";

/** YYYY-MM-DD for a moment, as a calendar day in Vietnam. */
export function vnDate(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
}

/** "2026-12-12" → "thứ Bảy 12/12" (due dates are plain calendar days). */
export function formatDueVi(due: string): string {
  const day = due.slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return due;
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 5));
  const weekday = new Intl.DateTimeFormat("vi-VN", { timeZone: TZ, weekday: "long" }).format(date);
  return `${weekday} ${m[3]}/${m[2]}`;
}

/**
 * Once a day (from the cron): remind students about work due today or tomorrow
 * that they haven't handed in. At most one notification per student per day.
 */
export async function runDeadlineReminders(now = new Date()): Promise<{ students: number; sent: number }> {
  if (!isPushConfigured()) return { students: 0, sent: 0 };
  const today = vnDate(now);
  const tomorrow = vnDate(new Date(now.getTime() + 24 * 3600 * 1000));

  const rows = await queryAll<{
    student_id: string;
    sa_id: string;
    title: string;
    due: string;
  }>(
    `SELECT sa.student_id, sa.id AS sa_id, a.title, substr(a.due_date, 1, 10) AS due
     FROM student_assignments sa
     JOIN assignments a ON a.id = sa.assignment_id
     JOIN users u ON u.id = sa.student_id AND u.disabled = 0
     WHERE sa.status IN ('not_submitted', 'revision_requested')
       AND a.due_date IS NOT NULL
       AND substr(a.due_date, 1, 10) IN (?, ?)
     ORDER BY a.due_date ASC`,
    [today, tomorrow]
  );

  const byStudent = new Map<string, typeof rows>();
  for (const r of rows) {
    const list = byStudent.get(r.student_id) ?? [];
    list.push(r);
    byStudent.set(r.student_id, list);
  }

  // Forget old dedupe keys so the table stays tiny.
  const cutoff = new Date(now.getTime() - 30 * 24 * 3600 * 1000).toISOString();
  await execute("DELETE FROM notify_log WHERE created_at < ?", [cutoff]);

  let sent = 0;
  for (const [studentId, items] of byStudent) {
    const key = `due:${studentId}:${today}`;
    const claimed = await execute(
      "INSERT INTO notify_log (key, created_at) VALUES (?, ?) ON CONFLICT (key) DO NOTHING",
      [key, now.toISOString()]
    );
    if (!claimed.changes) continue;

    const dueToday = items.some((i) => i.due === today);
    const title =
      items.length === 1
        ? dueToday
          ? "Hôm nay hết hạn nộp bài"
          : "Ngày mai hết hạn nộp bài"
        : `Bạn có ${items.length} bài sắp hết hạn`;
    const body = items.map((i) => i.title).join(" · ");
    sent += await sendPushNow([studentId], {
      title,
      body,
      url: items.length === 1 ? `/student/assignments/${items[0].sa_id}` : "/student",
      tag: "due-reminder",
    });
  }
  return { students: byStudent.size, sent };
}
