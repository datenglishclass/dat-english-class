import { getDb } from "./db";
import type { SessionUser } from "./types";

export type NotificationTone = "coral" | "amber" | "blue" | "green";
export type NotificationIcon =
  | "recheck"
  | "grade"
  | "review"
  | "homework"
  | "revision"
  | "feedback"
  | "goal"
  | "calendar"
  | "sparkle";

export interface HomeNotification {
  id: string;
  badge: string;
  tone: NotificationTone;
  title: string;
  subtitle: string;
  href: string;
  meta: string;
  icon: NotificationIcon;
  urgent?: boolean;
}

function formatDueLabel(dueDate: string | null): string {
  if (!dueDate) return "Chưa có hạn";
  const parts = dueDate.split("-");
  if (parts.length === 3) {
    return `Hạn ${parts[2]}/${parts[1]}`;
  }
  return dueDate;
}

function formatShortDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  return `${day}/${month}`;
}

function cleanAssignmentTitle(title: string): string {
  return title
    .replace(/^Đợt\s*\d+\s*[·\-–:]\s*/i, "")
    .replace(/\s*\(Google Docs\)/i, "")
    .trim();
}

function truncateText(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function getTeacherNotifications(user: SessionUser): HomeNotification[] {
  const db = getDb();
  const cards: HomeNotification[] = [];

  // 1. Urgent: pending_recheck submissions (student resubmitted revision)
  const recheckRows = db
    .prepare(
      `SELECT sa.id, sa.updated_at, a.title AS assignment_title, a.skill,
              u.name AS student_name, c.name AS class_name
       FROM student_assignments sa
       JOIN assignments a ON a.id = sa.assignment_id
       JOIN classes c ON c.id = sa.class_id
       JOIN users u ON u.id = sa.student_id
       WHERE c.teacher_id = ? AND sa.status = 'pending_recheck'
       ORDER BY sa.updated_at DESC
       LIMIT 5`
    )
    .all(user.id) as Array<{
    id: string;
    updated_at: string;
    assignment_title: string;
    skill: string;
    student_name: string;
    class_name: string;
  }>;

  if (recheckRows.length > 0) {
    const top = recheckRows[0];
    cards.push({
      id: `teacher-recheck-${top.id}`,
      badge:
        recheckRows.length > 1
          ? `${recheckRows.length} bản sửa chờ kiểm tra`
          : "Cần kiểm tra lại",
      tone: "coral",
      title: `${top.student_name} đã nộp bản sửa`,
      subtitle: truncateText(cleanAssignmentTitle(top.assignment_title), 48),
      href: `/teacher/grading/${top.id}`,
      meta: top.skill === "speaking" ? "Speaking" : "Writing",
      icon: "recheck",
      urgent: true,
    });
  }

  // 2. Pending first-time grading submissions
  const pendingRows = db
    .prepare(
      `SELECT sa.id, sa.updated_at, a.title AS assignment_title, a.skill,
              u.name AS student_name, c.name AS class_name
       FROM student_assignments sa
       JOIN assignments a ON a.id = sa.assignment_id
       JOIN classes c ON c.id = sa.class_id
       JOIN users u ON u.id = sa.student_id
       WHERE c.teacher_id = ? AND sa.status = 'pending_feedback'
       ORDER BY sa.updated_at DESC
       LIMIT 10`
    )
    .all(user.id) as Array<{
    id: string;
    updated_at: string;
    assignment_title: string;
    skill: string;
    student_name: string;
    class_name: string;
  }>;

  if (pendingRows.length > 0) {
    const first = pendingRows[0];
    const extraCount = pendingRows.length - 1;
    cards.push({
      id: `teacher-pending-${first.id}`,
      badge: `${pendingRows.length} bài chờ chấm`,
      tone: "amber",
      title: `Chấm bài cho ${first.student_name}`,
      subtitle:
        extraCount > 0
          ? `${truncateText(cleanAssignmentTitle(first.assignment_title), 32)} (+${extraCount} bài)`
          : truncateText(cleanAssignmentTitle(first.assignment_title), 48),
      href: `/teacher/grading/${first.id}`,
      meta: first.skill === "speaking" ? "Speaking" : "Writing",
      icon: "grade",
      urgent: true,
    });
  }

  // 3. Class lessons flagged as partially taught or needing review scheduling
  const reviewLessons = db
    .prepare(
      `SELECT cl.id, cl.class_id, cl.order_index, cl.title, cl.status,
              cl.review_needed_note, cl.review_needs_scheduling, c.name AS class_name
       FROM class_lessons cl
       JOIN classes c ON c.id = cl.class_id
       WHERE c.teacher_id = ?
         AND (cl.status = 'partially_taught'
              OR cl.review_needs_scheduling = 1
              OR TRIM(cl.review_needed_note) != '')
       ORDER BY cl.review_needs_scheduling DESC, cl.updated_at DESC
       LIMIT 4`
    )
    .all(user.id) as Array<{
    id: string;
    class_id: string;
    order_index: number;
    title: string;
    status: string;
    review_needed_note: string;
    review_needs_scheduling: number;
    class_name: string;
  }>;

  if (reviewLessons.length > 0) {
    const lesson = reviewLessons[0];
    const weekNum = Math.ceil(lesson.order_index / 2);
    cards.push({
      id: `teacher-review-${lesson.id}`,
      badge:
        lesson.review_needs_scheduling === 1
          ? "Cần xếp lịch ôn"
          : "Cần ôn lại bài",
      tone: "blue",
      title: `Week ${weekNum} · Lesson ${lesson.order_index} (${lesson.class_name.split("·")[0].replace("Intensive", "").trim()})`,
      subtitle: truncateText(
        lesson.review_needed_note || lesson.title,
        50
      ),
      href: `/teacher/classes/${lesson.class_id}`,
      meta: `Buổi ${lesson.order_index}`,
      icon: "review",
    });
  }

  // 4. Unsubmitted homework count & students
  const missingRows = db
    .prepare(
      `SELECT sa.id, u.name AS student_name, a.title AS assignment_title, a.due_date
       FROM student_assignments sa
       JOIN assignments a ON a.id = sa.assignment_id
       JOIN classes c ON c.id = sa.class_id
       JOIN users u ON u.id = sa.student_id
       WHERE c.teacher_id = ? AND sa.status = 'not_submitted'
       ORDER BY a.due_date ASC
       LIMIT 10`
    )
    .all(user.id) as Array<{
    id: string;
    student_name: string;
    assignment_title: string;
    due_date: string | null;
  }>;

  if (missingRows.length > 0) {
    const names = Array.from(new Set(missingRows.map((r) => r.student_name)))
      .slice(0, 2)
      .join(", ");
    const remaining = Math.max(0, missingRows.length - 2);
    cards.push({
      id: "teacher-missing-homework",
      badge: `${missingRows.length} bài chưa nộp`,
      tone: "green",
      title: "Theo dõi Homework theo tuần",
      subtitle:
        remaining > 0
          ? `Chưa nộp: ${names} và ${remaining} lượt khác`
          : `Chưa nộp: ${names}`,
      href: "/teacher/homework",
      meta: formatDueLabel(missingRows[0].due_date),
      icon: "homework",
    });
  }

  // Fill remaining slots (up to 4) with additional pending items or active class summaries
  if (cards.length < 4 && pendingRows.length > 1) {
    const second = pendingRows[1];
    cards.push({
      id: `teacher-pending-extra-${second.id}`,
      badge: "Hàng đợi chấm bài",
      tone: "amber",
      title: `${second.student_name} · ${second.skill === "speaking" ? "Speaking" : "Writing"}`,
      subtitle: truncateText(second.assignment_title, 54),
      href: `/teacher/grading/${second.id}`,
      meta: formatShortDate(second.updated_at) || "Mới nộp",
      icon: "grade",
    });
  }

  if (cards.length < 4) {
    const classes = db
      .prepare(
        `SELECT c.id, c.name, c.schedule_label,
                (SELECT COUNT(*) FROM class_enrollments ce WHERE ce.class_id = c.id) AS student_count,
                (SELECT COUNT(*) FROM class_lessons cl WHERE cl.class_id = c.id AND cl.status = 'taught') AS taught_count,
                (SELECT COUNT(*) FROM class_lessons cl WHERE cl.class_id = c.id) AS total_lessons
         FROM classes c
         WHERE c.teacher_id = ?
         ORDER BY c.created_at DESC
         LIMIT 4`
      )
      .all(user.id) as Array<{
      id: string;
      name: string;
      schedule_label: string;
      student_count: number;
      taught_count: number;
      total_lessons: number;
    }>;

    for (const cls of classes) {
      if (cards.length >= 4) break;
      cards.push({
        id: `teacher-class-${cls.id}`,
        badge: `${cls.taught_count}/${cls.total_lessons} buổi đã dạy`,
        tone: "blue",
        title: cls.name,
        subtitle: `${cls.student_count} học sinh · ${cls.schedule_label}`,
        href: `/teacher/classes/${cls.id}`,
        meta: "Lớp học",
        icon: "calendar",
      });
    }
  }

  while (cards.length < 4) {
    const fallbackIdx = cards.length + 1;
    cards.push({
      id: `teacher-calm-${fallbackIdx}`,
      badge: "Mọi việc gọn gàng",
      tone: "green",
      title:
        fallbackIdx === 4
          ? "Tạo bài tập mới cho lớp"
          : "Kiểm tra lộ trình Curriculum",
      subtitle:
        fallbackIdx === 4
          ? "Giao Writing Google Docs hoặc Speaking Part 1–3"
          : "Quản lý tiến độ Week & 2 lessons mỗi tuần",
      href: fallbackIdx === 4 ? "/teacher/homework" : "/teacher/curriculums",
      meta: "Sẵn sàng",
      icon: "sparkle",
    });
  }

  return cards.slice(0, 4);
}

function getStudentNotifications(user: SessionUser): HomeNotification[] {
  const db = getDb();
  const cards: HomeNotification[] = [];
  const usedAssignmentIds = new Set<string>();

  // 1. Urgent: assignments requiring revision (only student's own records + SENT feedback only)
  const revisionRows = db
    .prepare(
      `SELECT sa.id, a.title, a.skill, a.due_date,
              (SELECT f.next_action_goal
               FROM feedbacks f
               WHERE f.student_assignment_id = sa.id AND f.status = 'sent'
               ORDER BY f.sent_at DESC LIMIT 1) AS latest_goal
       FROM student_assignments sa
       JOIN assignments a ON a.id = sa.assignment_id
       WHERE sa.student_id = ? AND sa.status = 'revision_requested'
       ORDER BY sa.updated_at DESC
       LIMIT 3`
    )
    .all(user.id) as Array<{
    id: string;
    title: string;
    skill: string;
    due_date: string | null;
    latest_goal: string | null;
  }>;

  for (const row of revisionRows) {
    if (cards.length >= 2) break;
    usedAssignmentIds.add(row.id);
    cards.push({
      id: `stu-rev-${row.id}`,
      badge: "Cần sửa & nộp lại",
      tone: "coral",
      title: truncateText(cleanAssignmentTitle(row.title), 40),
      subtitle: truncateText(
        row.latest_goal || "Xem góp ý của thầy và nộp bản sửa tiếp theo",
        50
      ),
      href: `/student/assignments/${row.id}`,
      meta: row.skill === "speaking" ? "Speaking" : "Writing",
      icon: "revision",
      urgent: true,
    });
  }

  // 2. Unsubmitted homework for this student
  const notSubmittedRows = db
    .prepare(
      `SELECT sa.id, a.title, a.skill, a.due_date, a.make_copy_per_student
       FROM student_assignments sa
       JOIN assignments a ON a.id = sa.assignment_id
       WHERE sa.student_id = ? AND sa.status = 'not_submitted'
       ORDER BY a.due_date ASC
       LIMIT 3`
    )
    .all(user.id) as Array<{
    id: string;
    title: string;
    skill: string;
    due_date: string | null;
    make_copy_per_student: number;
  }>;

  for (const row of notSubmittedRows) {
    if (cards.length >= 3) break;
    usedAssignmentIds.add(row.id);
    cards.push({
      id: `stu-todo-${row.id}`,
      badge: "Bài tập chưa nộp",
      tone: "amber",
      title: truncateText(cleanAssignmentTitle(row.title), 40),
      subtitle:
        row.skill === "writing" && row.make_copy_per_student === 1
          ? "Đã có bản sao Google Docs riêng của bạn"
          : row.skill === "speaking"
          ? "Thu âm bài nói và nộp trực tiếp trong trang bài tập"
          : "Hoàn thành và nộp bài trước hạn",
      href: `/student/assignments/${row.id}`,
      meta: formatDueLabel(row.due_date),
      icon: "homework",
      urgent: true,
    });
  }

  // 3. Latest SENT feedback (strictly status = 'sent', never drafts, never teacher_private_note!)
  const sentFeedbacks = db
    .prepare(
      `SELECT f.id, f.student_assignment_id, f.next_action_goal, f.anchors_json,
              f.feedback_file_id, f.sent_at, a.title, a.skill
       FROM feedbacks f
       JOIN student_assignments sa ON sa.id = f.student_assignment_id
       JOIN assignments a ON a.id = sa.assignment_id
       WHERE sa.student_id = ? AND f.status = 'sent'
       ORDER BY f.sent_at DESC
       LIMIT 3`
    )
    .all(user.id) as Array<{
    id: string;
    student_assignment_id: string;
    next_action_goal: string;
    anchors_json: string;
    feedback_file_id: string | null;
    sent_at: string | null;
    title: string;
    skill: string;
  }>;

  if (sentFeedbacks.length > 0 && cards.length < 4) {
    const fb = sentFeedbacks[0];
    let anchorHint = "";
    try {
      const parsed = JSON.parse(fb.anchors_json || "[]") as Array<{
        label?: string;
      }>;
      if (Array.isArray(parsed) && parsed.length > 0 && parsed[0]?.label) {
        anchorHint = `Ghim ${parsed[0].label} · `;
      }
    } catch {
      anchorHint = "";
    }
    const fileHint = fb.feedback_file_id ? "Có file Word chấm bài · " : "";

    cards.push({
      id: `stu-fb-${fb.id}`,
      badge: "Feedback mới từ thầy",
      tone: "green",
      title: fb.feedback_file_id
        ? `File sửa · ${truncateText(cleanAssignmentTitle(fb.title), 28)}`
        : `Mục tiêu: ${truncateText(fb.next_action_goal || cleanAssignmentTitle(fb.title), 32)}`,
      subtitle: truncateText(
        `${fileHint}${anchorHint}${fb.next_action_goal || cleanAssignmentTitle(fb.title)}`,
        50
      ),
      href: `/student/assignments/${fb.student_assignment_id}`,
      meta: formatShortDate(fb.sent_at) || "Đã gửi",
      icon: "feedback",
    });
  }

  // 4. Submissions currently waiting for teacher grading / recheck
  const waitingRows = db
    .prepare(
      `SELECT sa.id, sa.status, sa.updated_at, a.title, a.skill
       FROM student_assignments sa
       JOIN assignments a ON a.id = sa.assignment_id
       WHERE sa.student_id = ? AND sa.status IN ('pending_feedback', 'pending_recheck')
       ORDER BY sa.updated_at DESC
       LIMIT 3`
    )
    .all(user.id) as Array<{
    id: string;
    status: string;
    updated_at: string;
    title: string;
    skill: string;
  }>;

  for (const row of waitingRows) {
    if (cards.length >= 4) break;
    if (usedAssignmentIds.has(row.id)) continue;
    usedAssignmentIds.add(row.id);
    cards.push({
      id: `stu-wait-${row.id}`,
      badge:
        row.status === "pending_recheck"
          ? "Chờ thầy kiểm tra lại"
          : "Đã nộp · Chờ chấm",
      tone: "blue",
      title: truncateText(cleanAssignmentTitle(row.title), 40),
      subtitle:
        row.status === "pending_recheck"
          ? "Bản sửa mới nhất đã gửi đến Thầy Đạt"
          : "Đã nộp thành công, đang chờ thầy chấm",
      href: `/student/assignments/${row.id}`,
      meta: formatShortDate(row.updated_at) || "Đã nộp",
      icon: "goal",
    });
  }

  // 5. Enrolled class & upcoming lesson progress (public schedule/title only)
  if (cards.length < 4) {
    const classInfo = db
      .prepare(
        `SELECT c.id, c.name, c.schedule_label, ce.target_band,
                (SELECT cl.order_index FROM class_lessons cl
                 WHERE cl.class_id = c.id AND cl.status != 'taught'
                 ORDER BY cl.order_index ASC LIMIT 1) AS next_order,
                (SELECT cl.title FROM class_lessons cl
                 WHERE cl.class_id = c.id AND cl.status != 'taught'
                 ORDER BY cl.order_index ASC LIMIT 1) AS next_title
         FROM class_enrollments ce
         JOIN classes c ON c.id = ce.class_id
         WHERE ce.student_id = ?
         ORDER BY ce.joined_at DESC
         LIMIT 1`
      )
      .get(user.id) as
      | {
          id: string;
          name: string;
          schedule_label: string;
          target_band: string;
          next_order: number | null;
          next_title: string | null;
        }
      | undefined;

    if (classInfo && cards.length < 4) {
      const weekNum = classInfo.next_order
        ? Math.ceil(classInfo.next_order / 2)
        : 1;
      cards.push({
        id: `stu-class-${classInfo.id}`,
        badge: `Mục tiêu Band ${classInfo.target_band}`,
        tone: "blue",
        title: classInfo.name,
        subtitle: classInfo.next_title
          ? `Week ${weekNum}: ${truncateText(classInfo.next_title, 44)}`
          : classInfo.schedule_label,
        href: "/student",
        meta: classInfo.schedule_label.split("·")[0]?.trim() || "Lịch học",
        icon: "calendar",
      });
    }
  }

  // 6. Overall completion progress card if still under 4
  if (cards.length < 4) {
    const stats = db
      .prepare(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS done
         FROM student_assignments
         WHERE student_id = ?`
      )
      .get(user.id) as { total: number; done: number | null };

    const done = stats?.done ?? 0;
    const total = stats?.total ?? 0;
    cards.push({
      id: "stu-progress-summary",
      badge: "Tiến độ của bạn",
      tone: "green",
      title:
        total > 0
          ? `Đã hoàn thành ${done}/${total} bài tập`
          : "Sẵn sàng cho chặng IELTS mới",
      subtitle: "Mở góc học tập để xem trọn lộ trình Speaking & Writing",
      href: "/student",
      meta: "Góc học tập",
      icon: "sparkle",
    });
  }

  while (cards.length < 4) {
    cards.push({
      id: `stu-ready-${cards.length + 1}`,
      badge: "Học đều mỗi tuần",
      tone: "green",
      title: "Xem lại mục tiêu kỹ năng",
      subtitle: "Ôn nhanh góp ý gần nhất trước buổi học tiếp theo",
      href: "/student",
      meta: "IELTS",
      icon: "goal",
    });
  }

  return cards.slice(0, 4);
}

function getGuestNotifications(): HomeNotification[] {
  return [
    {
      id: "guest-recheck",
      badge: "Thông báo cá nhân",
      tone: "coral",
      title: "Đăng nhập xem thông báo của bạn",
      subtitle: "Hiện bài cần sửa, lịch chấm và việc cần làm hôm nay",
      href: "/login",
      meta: "Cá nhân hóa",
      icon: "recheck",
      urgent: true,
    },
    {
      id: "guest-feedback",
      badge: "Speaking & Writing",
      tone: "green",
      title: "Feedback mốc 0:42 & file Word",
      subtitle: "Nhấn 1 chạm đi thẳng tới bài nộp và góp ý mới nhất",
      href: "/login",
      meta: "Riêng tư",
      icon: "feedback",
    },
    {
      id: "guest-homework",
      badge: "Homework theo tuần",
      tone: "amber",
      title: "Nhắc hạn nộp & bản sao Docs",
      subtitle: "Theo dõi rõ ai đã làm, ai chưa nộp theo từng Week",
      href: "/login",
      meta: "Google Docs",
      icon: "homework",
    },
    {
      id: "guest-curriculum",
      badge: "Lộ trình Week",
      tone: "blue",
      title: "Cập nhật buổi dạy & mục cần ôn",
      subtitle: "Mỗi tuần 2 lessons gọn gàng, bám sát tiến độ từng lớp",
      href: "/login",
      meta: "Curriculum",
      icon: "calendar",
    },
  ];
}

export function getHomeNotifications(
  user: SessionUser | null
): HomeNotification[] {
  if (!user) return getGuestNotifications();
  if (user.role === "teacher") return getTeacherNotifications(user);
  return getStudentNotifications(user);
}
