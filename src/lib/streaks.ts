import { execute, queryAll, queryOne } from "./db";
import type { SessionUser } from "./types";
import { addDays, vnDay } from "./vocab/shared";

export interface StreakMilestoneDef {
  days: 3 | 7 | 21 | 30;
  id: string;
  title: string;
  shortTitle: string;
  tagline: string;
  theme: "amber" | "coral" | "emerald" | "violet";
  unlocked: boolean;
  progressPct: number;
  daysRemaining: number;
}

export interface BonusBadgeDef {
  id: string;
  title: string;
  description: string;
  icon: "rocket" | "refresh" | "crown";
  unlocked: boolean;
}

export interface LeaderboardEntry {
  rank: number;
  studentId: string;
  name: string;
  avatarColor: string;
  className: string;
  currentStreak: number;
  longestStreak: number;
  totalActiveDays: number;
  activeToday: boolean;
  highestMilestone: number;
  unlockedMilestones: number[];
  bonusBadgeCount: number;
  isCurrentUser: boolean;
}

export interface DayActivity {
  date: string;
  dayLabel: string;
  active: boolean;
  isToday: boolean;
}

export interface StreakHubPayload {
  role: "teacher" | "student";
  todayDate: string;
  myStreak: {
    currentStreak: number;
    longestStreak: number;
    totalActiveDays: number;
    activeToday: boolean;
    nextMilestoneDays: number | null;
    daysToNextMilestone: number;
    recent7Days: DayActivity[];
    milestones: StreakMilestoneDef[];
    bonusBadges: BonusBadgeDef[];
  } | null;
  leaderboard: LeaderboardEntry[];
  classSummary: {
    totalStudents: number;
    activeTodayCount: number;
    legend30Count: number;
    topStreak: number;
  };
}

const MILESTONE_CONFIG: Array<{
  days: 3 | 7 | 21 | 30;
  id: string;
  title: string;
  shortTitle: string;
  tagline: string;
  theme: "amber" | "coral" | "emerald" | "violet";
}> = [
  {
    days: 3,
    id: "streak-3",
    title: "Tia Lửa Khởi Động",
    shortTitle: "Chuỗi 3 ngày",
    tagline: "3 ngày liên tiếp làm bài đều đặn — khởi động cực cháy!",
    theme: "amber",
  },
  {
    days: 7,
    id: "streak-7",
    title: "Ngọn Lửa Tuần Lễ",
    shortTitle: "Chuỗi 7 ngày",
    tagline: "Trọn vẹn 1 tuần không bỏ ngày nào — giữ nhịp siêu bền!",
    theme: "coral",
  },
  {
    days: 21,
    id: "streak-21",
    title: "Chiến Binh Thói Quen",
    shortTitle: "Chuỗi 21 ngày",
    tagline: "21 ngày hình thành thói quen vàng chinh phục Band IELTS!",
    theme: "emerald",
  },
  {
    days: 30,
    id: "streak-30",
    title: "Huyền Thoại 30 Ngày",
    shortTitle: "Chuỗi 30 ngày",
    tagline: "30 ngày liên tiếp bất bại — đỉnh cao kỷ luật lớp học!",
    theme: "violet",
  },
];

// Days are Vietnam days. The server runs on UTC, where a 06:00 study session
// would still count for the day before.
function daysAgoDateStr(daysAgo: number): string {
  return addDays(vnDay(), -daysAgo);
}

/** A streak lives while the last active day is today or yesterday. */
function liveStreak(current: number, lastActive: string | null): number {
  return lastActive && lastActive >= daysAgoDateStr(1) ? current : 0;
}

function buildConsecutiveDates(count: number, endDaysAgo: number): string[] {
  const list: string[] = [];
  const cap = Math.min(count, 45);
  for (let i = cap - 1; i >= 0; i--) {
    list.push(daysAgoDateStr(endDaysAgo + i));
  }
  return list;
}

const DEMO_STREAK_PRESETS: Record<
  string,
  { current: number; longest: number; total: number; endDaysAgo: number }
> = {
  "stu-phuong": { current: 32, longest: 32, total: 36, endDaysAgo: 0 },
  "stu-khoa": { current: 22, longest: 24, total: 28, endDaysAgo: 0 },
  "stu-linh": { current: 8, longest: 12, total: 19, endDaysAgo: 1 },
  "stu-minh": { current: 5, longest: 7, total: 14, endDaysAgo: 0 },
  "stu-ngoc": { current: 3, longest: 6, total: 11, endDaysAgo: 1 },
  "stu-an": { current: 1, longest: 4, total: 7, endDaysAgo: 0 },
};

export async function ensureStudentStreaksSeeded(): Promise<void> {
  const students = await queryAll<{ id: string }>(
    `SELECT u.id FROM users u LEFT JOIN student_streaks ss ON ss.student_id = u.id
     WHERE u.role = 'student' AND ss.student_id IS NULL`
  );

  const nowIso = new Date().toISOString();

  for (const s of students) {
    const preset = DEMO_STREAK_PRESETS[s.id];
    if (preset) {
      const dates = buildConsecutiveDates(preset.current, preset.endDaysAgo);
      const lastDate = dates[dates.length - 1] ?? null;
      await execute(
        `INSERT INTO student_streaks
         (student_id, current_streak, longest_streak, last_active_date, total_active_days, active_dates_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (student_id) DO NOTHING`,
        [
          s.id,
          preset.current,
          preset.longest,
          lastDate,
          preset.total,
          JSON.stringify(dates),
          nowIso,
        ]
      );
    } else {
      await execute(
        `INSERT INTO student_streaks
         (student_id, current_streak, longest_streak, last_active_date, total_active_days, active_dates_json, updated_at)
         VALUES (?, 0, 0, NULL, 0, '[]', ?)
         ON CONFLICT (student_id) DO NOTHING`,
        [s.id, nowIso]
      );
    }
  }
}

export async function recordStudentStreakActivity(studentId: string): Promise<{
  currentStreak: number;
  longestStreak: number;
  alreadyActiveToday: boolean;
  newlyUnlockedMilestones: number[];
}> {
  await ensureStudentStreaksSeeded();
  const today = vnDay();
  const yesterday = daysAgoDateStr(1);

  const row = await queryOne<{
    current_streak: number;
    longest_streak: number;
    last_active_date: string | null;
    total_active_days: number;
    active_dates_json: string;
  }>(
    `SELECT current_streak, longest_streak, last_active_date, total_active_days, active_dates_json
     FROM student_streaks
     WHERE student_id = ?`,
    [studentId]
  );

  if (!row) {
    const nowIso = new Date().toISOString();
    await execute(
      `INSERT INTO student_streaks
       (student_id, current_streak, longest_streak, last_active_date, total_active_days, active_dates_json, updated_at)
       VALUES (?, 1, 1, ?, 1, ?, ?)`,
      [studentId, today, JSON.stringify([today]), nowIso]
    );
    return {
      currentStreak: 1,
      longestStreak: 1,
      alreadyActiveToday: false,
      newlyUnlockedMilestones: [],
    };
  }

  if (row.last_active_date === today) {
    return {
      currentStreak: row.current_streak,
      longestStreak: row.longest_streak,
      alreadyActiveToday: true,
      newlyUnlockedMilestones: [],
    };
  }

  const prevLongest = row.longest_streak;
  const nextCurrent =
    row.last_active_date === yesterday ? row.current_streak + 1 : 1;
  const nextLongest = Math.max(prevLongest, nextCurrent);
  const nextTotal = row.total_active_days + 1;

  let dates: string[] = [];
  try {
    const parsed = JSON.parse(row.active_dates_json || "[]");
    if (Array.isArray(parsed)) dates = parsed.filter((x) => typeof x === "string");
  } catch {
    dates = [];
  }
  if (!dates.includes(today)) {
    dates.push(today);
  }
  if (dates.length > 60) {
    dates = dates.slice(-60);
  }

  const nowIso = new Date().toISOString();
  await execute(
    `UPDATE student_streaks
     SET current_streak = ?, longest_streak = ?, last_active_date = ?,
         total_active_days = ?, active_dates_json = ?, updated_at = ?
     WHERE student_id = ?`,
    [
      nextCurrent,
      nextLongest,
      today,
      nextTotal,
      JSON.stringify(dates),
      nowIso,
      studentId,
    ]
  );

  const newlyUnlockedMilestones = MILESTONE_CONFIG.filter(
    (m) => prevLongest < m.days && nextLongest >= m.days
  ).map((m) => m.days);

  return {
    currentStreak: nextCurrent,
    longestStreak: nextLongest,
    alreadyActiveToday: false,
    newlyUnlockedMilestones,
  };
}

function getVietnameseDayLabel(date: string): string {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  if (day === 0) return "CN";
  return `T${day + 1}`;
}

export async function getStreakHubData(
  user: SessionUser
): Promise<StreakHubPayload> {
  await ensureStudentStreaksSeeded();
  const today = vnDay();

  const stored = await queryAll<{
    student_id: string;
    name: string;
    avatar_color: string;
    current_streak: number;
    longest_streak: number;
    last_active_date: string | null;
    total_active_days: number;
    active_dates_json: string;
    class_name: string | null;
    submission_count: number;
    revision_count: number;
  }>(
    `SELECT u.id AS student_id, u.name, u.avatar_color,
            ss.current_streak, ss.longest_streak, ss.last_active_date,
            ss.total_active_days, ss.active_dates_json,
            (SELECT c.name FROM class_enrollments ce
             JOIN classes c ON c.id = ce.class_id
             WHERE ce.student_id = u.id
             ORDER BY ce.joined_at DESC LIMIT 1) AS class_name,
            (SELECT COUNT(*) FROM submission_versions sv
             JOIN student_assignments sa ON sa.id = sv.student_assignment_id
             WHERE sa.student_id = u.id) AS submission_count,
            (SELECT COUNT(*) FROM submission_versions sv
             JOIN student_assignments sa ON sa.id = sv.student_assignment_id
             WHERE sa.student_id = u.id AND sv.version_number >= 2) AS revision_count
     FROM users u
     JOIN student_streaks ss ON ss.student_id = u.id
     WHERE u.role = 'student'`
  );
  // current_streak is only written when a student studies, so a broken streak
  // keeps its old number in the table: work out today's value before ranking.
  const rows = stored
    .map((r) => ({ ...r, current_streak: liveStreak(r.current_streak, r.last_active_date) }))
    .sort(
      (a, b) =>
        b.current_streak - a.current_streak ||
        b.longest_streak - a.longest_streak ||
        b.total_active_days - a.total_active_days ||
        a.name.localeCompare(b.name, "vi")
    );

  const leaderboard: LeaderboardEntry[] = rows.map((r, idx) => {
    const rank = idx + 1;
    const best = Math.max(r.current_streak, r.longest_streak);
    const unlockedMilestones = MILESTONE_CONFIG.filter(
      (m) => best >= m.days
    ).map((m) => m.days);
    const bonusBadgeCount =
      (r.submission_count >= 2 ? 1 : 0) +
      (r.revision_count >= 1 ? 1 : 0) +
      (rank === 1 && r.current_streak > 0 ? 1 : 0);

    return {
      rank,
      studentId: r.student_id,
      name: r.name,
      avatarColor: r.avatar_color || "#256FE5",
      className: r.class_name || "DAT'S ENGLISH CLASS",
      currentStreak: r.current_streak,
      longestStreak: r.longest_streak,
      totalActiveDays: r.total_active_days,
      activeToday: r.last_active_date === today,
      highestMilestone:
        unlockedMilestones.length > 0
          ? unlockedMilestones[unlockedMilestones.length - 1]
          : 0,
      unlockedMilestones,
      bonusBadgeCount,
      isCurrentUser: r.student_id === user.id,
    };
  });

  let myStreak: StreakHubPayload["myStreak"] = null;
  if (user.role === "student") {
    const meRow = rows.find((r) => r.student_id === user.id);
    const meRank =
      leaderboard.find((e) => e.studentId === user.id)?.rank ?? 999;

    const current = meRow?.current_streak ?? 0;
    const longest = meRow?.longest_streak ?? 0;
    const best = Math.max(current, longest);
    const activeToday = meRow?.last_active_date === today;

    let activeDatesSet = new Set<string>();
    try {
      const parsed = JSON.parse(meRow?.active_dates_json || "[]");
      if (Array.isArray(parsed)) {
        activeDatesSet = new Set(parsed.filter((x) => typeof x === "string"));
      }
    } catch {
      activeDatesSet = new Set<string>();
    }

    const recent7Days: DayActivity[] = Array.from({ length: 7 }, (_, i) => {
      const ds = daysAgoDateStr(6 - i);
      return {
        date: ds,
        dayLabel: getVietnameseDayLabel(ds),
        active: activeDatesSet.has(ds),
        isToday: ds === today,
      };
    });

    const milestones: StreakMilestoneDef[] = MILESTONE_CONFIG.map((m) => {
      const unlocked = best >= m.days;
      const progressPct = Math.min(100, Math.round((current / m.days) * 100));
      const daysRemaining = unlocked ? 0 : Math.max(0, m.days - current);
      return {
        ...m,
        unlocked,
        progressPct: unlocked ? 100 : progressPct,
        daysRemaining,
      };
    });

    const nextMilestone = MILESTONE_CONFIG.find((m) => current < m.days) ?? null;

    const bonusBadges: BonusBadgeDef[] = [
      {
        id: "badge-active-submitter",
        title: "Chăm Nộp Bài",
        description: "Đã nộp từ 2 bài tập Speaking/Writing trở lên",
        icon: "rocket",
        unlocked: (meRow?.submission_count ?? 0) >= 2,
      },
      {
        id: "badge-revision-pro",
        title: "Chăm Sửa Bài V2",
        description: "Đã tiếp thu góp ý và nộp bản sửa phiên bản 2+",
        icon: "refresh",
        unlocked: (meRow?.revision_count ?? 0) >= 1,
      },
      {
        id: "badge-top-1",
        title: "Quán Quân Chuỗi",
        description: "Đang dẫn đầu bảng xếp hạng giữ chuỗi toàn lớp",
        icon: "crown",
        unlocked: meRank === 1 && current > 0,
      },
    ];

    myStreak = {
      currentStreak: current,
      longestStreak: longest,
      totalActiveDays: meRow?.total_active_days ?? 0,
      activeToday,
      nextMilestoneDays: nextMilestone?.days ?? null,
      daysToNextMilestone: nextMilestone
        ? Math.max(0, nextMilestone.days - current)
        : 0,
      recent7Days,
      milestones,
      bonusBadges,
    };
  }

  return {
    role: user.role,
    todayDate: today,
    myStreak,
    leaderboard,
    classSummary: {
      totalStudents: leaderboard.length,
      activeTodayCount: leaderboard.filter((e) => e.activeToday).length,
      legend30Count: leaderboard.filter((e) => e.highestMilestone >= 30).length,
      topStreak: leaderboard[0]?.currentStreak ?? 0,
    },
  };
}
