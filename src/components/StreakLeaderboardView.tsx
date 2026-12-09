"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  Check,
  Crown,
  Flame,
  Lock,
  RefreshCw,
  Rocket,
  Sparkles,
  Trophy,
  Zap,
} from "lucide-react";
import type {
  BonusBadgeDef,
  LeaderboardEntry,
  StreakHubPayload,
  StreakMilestoneDef,
} from "@/lib/streaks";

function MilestoneBadgeArt({
  days,
  unlocked,
}: {
  days: 3 | 7 | 21 | 30;
  unlocked: boolean;
}) {
  const palette =
    days === 3
      ? { bg1: "#FFE082", bg2: "#FF9F1C", rim: "#F59E0B", accent: "#FFF8DC" }
      : days === 7
      ? { bg1: "#FFAB76", bg2: "#FF5A4E", rim: "#E11D48", accent: "#FFF1EC" }
      : days === 21
      ? { bg1: "#6EE7B7", bg2: "#0EA5A4", rim: "#0F766E", accent: "#ECFDF5" }
      : { bg1: "#C4B5FD", bg2: "#7C3AED", rim: "#F59E0B", accent: "#FEF3C7" };

  return (
    <div
      className={`relative mx-auto flex h-20 w-20 items-center justify-center transition-transform duration-300 group-hover:scale-110 ${
        unlocked ? "animate-badge-float" : "grayscale opacity-60"
      }`}
    >
      <svg
        viewBox="0 0 88 88"
        className="h-20 w-20 drop-shadow-md"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`grad-${days}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={palette.bg1} />
            <stop offset="100%" stopColor={palette.bg2} />
          </linearGradient>
        </defs>

        {/* Outer scalloped / star medallion */}
        {days === 30 ? (
          <polygon
            points="44,4 54,14 68,12 72,26 84,34 78,48 84,62 72,70 68,84 54,82 44,88 34,82 20,84 16,70 4,62 10,48 4,34 16,26 20,12 34,14"
            fill={`url(#grad-${days})`}
            stroke={palette.rim}
            strokeWidth="3"
          />
        ) : days === 21 ? (
          <polygon
            points="44,6 76,22 76,62 44,82 12,62 12,22"
            fill={`url(#grad-${days})`}
            stroke={palette.rim}
            strokeWidth="3"
            strokeLinejoin="round"
          />
        ) : (
          <circle
            cx="44"
            cy="44"
            r="38"
            fill={`url(#grad-${days})`}
            stroke={palette.rim}
            strokeWidth="3"
          />
        )}

        {/* Inner glossy highlight ring */}
        <circle
          cx="44"
          cy="44"
          r="29"
          fill="none"
          stroke="rgba(255,255,255,0.55)"
          strokeWidth="2.2"
          strokeDasharray={days === 30 ? "5 4" : undefined}
        />

        {/* Top Crown for 30-day Legend */}
        {days === 30 && (
          <path
            d="M31 28L35 19L44 25L53 19L57 28H31Z"
            fill="#FDE047"
            stroke="#B45309"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        )}

        {/* Stylized playful flame */}
        <path
          d="M44 23C44 23 55 33 55 44C55 51 50 56 44 56C38 56 33 51 33 44C33 38 37 33 39 30C39 34 42 35 42 35C41 30 44 23 44 23Z"
          fill={palette.accent}
          opacity="0.92"
        />

        {/* Bold Milestone Number Pill */}
        <rect
          x="24"
          y="53"
          width="40"
          height="20"
          rx="10"
          fill="#10243F"
        />
        <text
          x="44"
          y="67"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="12"
          fontWeight="800"
          fontFamily="system-ui, sans-serif"
        >
          {days}D
        </text>
      </svg>

      {!unlocked && (
        <span className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-[#10243f] text-white shadow-sm ring-2 ring-white">
          <Lock className="h-3.5 w-3.5" />
        </span>
      )}
    </div>
  );
}

function MilestoneCard({ item }: { item: StreakMilestoneDef }) {
  const themeStyles = {
    amber: {
      border: item.unlocked
        ? "border-amber-300 bg-gradient-to-b from-amber-50/90 to-white"
        : "border-[#dce8f8] bg-white/85",
      pill: "bg-amber-100 text-amber-800",
      bar: "bg-gradient-to-r from-amber-400 to-orange-500",
    },
    coral: {
      border: item.unlocked
        ? "border-rose-300 bg-gradient-to-b from-rose-50/90 to-white"
        : "border-[#dce8f8] bg-white/85",
      pill: "bg-rose-100 text-rose-800",
      bar: "bg-gradient-to-r from-orange-400 to-rose-500",
    },
    emerald: {
      border: item.unlocked
        ? "border-emerald-300 bg-gradient-to-b from-emerald-50/90 to-white"
        : "border-[#dce8f8] bg-white/85",
      pill: "bg-emerald-100 text-emerald-800",
      bar: "bg-gradient-to-r from-emerald-400 to-teal-500",
    },
    violet: {
      border: item.unlocked
        ? "border-violet-300 bg-gradient-to-b from-violet-50/90 to-white"
        : "border-[#dce8f8] bg-white/85",
      pill: "bg-violet-100 text-violet-800",
      bar: "bg-gradient-to-r from-violet-500 to-amber-500",
    },
  }[item.theme];

  return (
    <div
      className={`group rounded-3xl border-2 p-4 text-center shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-md flex flex-col justify-between gap-3 ${themeStyles.border}`}
    >
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-1">
          <span
            className={`rounded-full px-2.5 py-0.5 text-[12px] font-extrabold ${themeStyles.pill}`}
          >
            {item.shortTitle}
          </span>
          {item.unlocked ? (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500 px-2 py-0.5 text-[12px] font-extrabold text-white">
              <Check className="h-3 w-3 stroke-[3]" /> Đạt
            </span>
          ) : (
            <span className="text-[12px] font-bold text-[#647b99]">
              Còn {item.daysRemaining}d
            </span>
          )}
        </div>

        <MilestoneBadgeArt days={item.days} unlocked={item.unlocked} />

        <div>
          <h3 className="text-sm font-extrabold text-[#10243f]">{item.title}</h3>
          <p className="mt-0.5 text-[12px] font-medium text-[#546d8c] leading-snug">
            {item.tagline}
          </p>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="space-y-1">
        <div className="h-2 rounded-full bg-[#e9f0fa] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${themeStyles.bar}`}
            style={{ width: `${item.progressPct}%` }}
          />
        </div>
        <p className="text-[12px] font-extrabold text-[#5c7494]">
          {item.unlocked ? "Đã mở khóa huy hiệu!" : `${item.progressPct}% chặng đường`}
        </p>
      </div>
    </div>
  );
}

function BonusBadgePill({ badge }: { badge: BonusBadgeDef }) {
  const Icon =
    badge.icon === "rocket"
      ? Rocket
      : badge.icon === "refresh"
      ? RefreshCw
      : Crown;

  return (
    <div
      className={`rounded-2xl border p-3.5 flex items-center gap-3 transition ${
        badge.unlocked
          ? "border-amber-200 bg-gradient-to-r from-[#fffdf4] to-[#fff6e5] shadow-xs"
          : "border-[#dce8f8] bg-white/70 opacity-70"
      }`}
    >
      <span
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
          badge.unlocked
            ? "bg-gradient-to-br from-[#ff9f1c] to-[#ff6b35] text-white shadow-sm"
            : "bg-slate-100 text-slate-400"
        }`}
      >
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <p className="text-xs font-extrabold text-[#10243f] truncate">
            {badge.title}
          </p>
          {badge.unlocked && (
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-500" />
          )}
        </div>
        <p className="text-[12px] font-medium text-[#546d8c] leading-snug mt-0.5">
          {badge.description}
        </p>
      </div>
    </div>
  );
}

function PodiumColumn({
  entry,
  place,
}: {
  entry: LeaderboardEntry;
  place: 1 | 2 | 3;
}) {
  const styles =
    place === 1
      ? {
          height: "min-h-[178px]",
          bg: "bg-gradient-to-b from-[#fff5cc] via-[#ffe699] to-[#ffd166] border-amber-300",
          badge: "bg-[#f59e0b] text-white",
          label: "Hạng 1",
        }
      : place === 2
      ? {
          height: "min-h-[148px]",
          bg: "bg-gradient-to-b from-[#f4f7fb] via-[#e8eef7] to-[#dce5f2] border-slate-300",
          badge: "bg-slate-600 text-white",
          label: "Hạng 2",
        }
      : {
          height: "min-h-[132px]",
          bg: "bg-gradient-to-b from-[#fff1e6] via-[#ffe0c7] to-[#f8cba6] border-orange-300",
          badge: "bg-orange-600 text-white",
          label: "Hạng 3",
        };

  return (
    <div
      className={`flex flex-col items-center justify-end ${
        place === 1 ? "order-2 sm:order-2" : place === 2 ? "order-1 sm:order-1" : "order-3 sm:order-3"
      }`}
    >
      {/* Floating Crown for #1 */}
      {place === 1 && (
        <div className="mb-1.5 flex items-center gap-1 rounded-full bg-amber-100 border border-amber-300 px-2.5 py-0.5 text-[12px] font-extrabold text-amber-800 animate-bounce">
          <Crown className="h-3.5 w-3.5 fill-amber-400 text-amber-600" />
          Quán quân chuỗi
        </div>
      )}

      {/* Avatar */}
      <div className="relative mb-2">
        <div
          className={`flex items-center justify-center rounded-full font-extrabold text-white shadow-md ring-4 ring-white ${
            place === 1 ? "h-16 w-16 text-xl" : "h-13 w-13 text-base"
          }`}
          style={{ backgroundColor: entry.avatarColor }}
        >
          {entry.name.trim().slice(0, 1).toUpperCase()}
        </div>
        <span
          className={`absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-extrabold shadow-xs ring-2 ring-white ${styles.badge}`}
        >
          {place}
        </span>
      </div>

      {/* Podium Pedestal */}
      <div
        className={`w-full rounded-t-3xl rounded-b-2xl border-2 p-3.5 text-center shadow-sm flex flex-col justify-between ${styles.height} ${styles.bg}`}
      >
        <div>
          <p className="text-xs sm:text-sm font-extrabold text-[#10243f] line-clamp-1">
            {entry.name}
          </p>
          <p className="text-[12px] font-bold text-[#4b6584] truncate">
            {entry.className.split("·")[0]?.trim()}
          </p>
        </div>

        <div className="my-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-3 py-1 text-sm font-extrabold text-[#c2410c] shadow-xs">
            <Flame className="h-4 w-4 fill-[#ff6b35] text-[#ff6b35]" />
            {entry.currentStreak} ngày
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-1">
          {entry.unlockedMilestones.length > 0 ? (
            entry.unlockedMilestones.map((m) => (
              <span
                key={m}
                className="rounded-full bg-[#10243f] px-2 py-0.5 text-[12px] font-extrabold text-white"
              >
                {m}D
              </span>
            ))
          ) : (
            <span className="text-[12px] font-bold text-[#5c7494]">
              Đang tăng tốc
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export function StreakLeaderboardView() {
  const [data, setData] = useState<StreakHubPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [checkingIn, setCheckingIn] = useState(false);
  const [celebrationMsg, setCelebrationMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const res = await fetch("/api/streaks", { cache: "no-store" });
    if (res.ok) {
      setData(await res.json());
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleDailyCheckIn() {
    setCheckingIn(true);
    const res = await fetch("/api/streaks/checkin", { method: "POST" });
    if (res.ok) {
      const json = await res.json();
      if (json.hub) {
        setData(json.hub);
      }
      if (json.alreadyActiveToday) {
        setCelebrationMsg("Hôm nay bạn đã thắp lửa giữ chuỗi rồi! Quá đỉnh 🔥");
      } else if (
        Array.isArray(json.newlyUnlockedMilestones) &&
        json.newlyUnlockedMilestones.length > 0
      ) {
        setCelebrationMsg(
          `Chúc mừng! Bạn vừa chạm mốc chuỗi ${json.currentStreak} ngày và mở khóa huy hiệu ${json.newlyUnlockedMilestones.join(", ")} ngày! 🎉`
        );
      } else {
        setCelebrationMsg(
          `Tuyệt vời! Chuỗi học tập của bạn đã lên ${json.currentStreak} ngày liên tiếp 🔥`
        );
      }
    }
    setCheckingIn(false);
  }

  if (loading || !data) {
    return (
      <div className="max-w-5xl mx-auto space-y-4">
        <div className="h-44 rounded-3xl bg-white/70 animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-48 rounded-3xl bg-white/70 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const myStreak = data.myStreak;
  const top3 = data.leaderboard.slice(0, 3);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Celebratory Toast Banner */}
      {celebrationMsg && (
        <div className="rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-[#fff8db] via-[#fff2cc] to-[#ffe8b3] px-5 py-3.5 flex items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-2.5 text-sm font-extrabold text-[#9a3412]">
            <Sparkles className="h-5 w-5 shrink-0 text-amber-500 animate-spin" />
            <span>{celebrationMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setCelebrationMsg(null)}
            className="text-xs font-extrabold text-[#9a3412]/70 hover:text-[#9a3412] cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}

      {/* STUDENT PLAYFUL STREAK HERO OR TEACHER OVERVIEW HERO */}
      {myStreak ? (
        <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#ff8c24] via-[#ff6b35] to-[#e63946] p-6 sm:p-8 text-white shadow-xl">
          {/* Playful decorative floating glows */}
          <div className="pointer-events-none absolute -top-12 -right-12 h-48 w-48 rounded-full bg-yellow-300/25 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-10 left-1/3 h-40 w-40 rounded-full bg-white/15 blur-2xl" />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7 space-y-3">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 backdrop-blur-xs px-3 py-1 text-[12px] font-extrabold uppercase tracking-wider">
                <Zap className="h-3.5 w-3.5 text-[#fde047]" />
                Chuỗi làm bài &amp; Rèn luyện IELTS
              </div>

              <div className="flex items-center gap-4">
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-3xl bg-white/20 backdrop-blur-md border border-white/30 shadow-inner">
                  <Flame className="h-12 w-12 fill-[#fde047] text-[#fffbeb] animate-flame-wiggle" />
                </div>
                <div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-5xl sm:text-6xl font-black tracking-tight">
                      {myStreak.currentStreak}
                    </span>
                    <span className="text-lg sm:text-xl font-extrabold text-white/95">
                      ngày liên tiếp!
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm font-semibold text-white/90 mt-0.5">
                    Kỷ lục cá nhân:{" "}
                    <strong>{myStreak.longestStreak} ngày</strong> · Tổng{" "}
                    <strong>{myStreak.totalActiveDays} ngày</strong> học chăm
                  </p>
                </div>
              </div>

              {/* 7-Day Activity Dots */}
              <div className="pt-2 flex flex-wrap items-center gap-2">
                {myStreak.recent7Days.map((day) => (
                  <div
                    key={day.date}
                    className={`flex flex-col items-center justify-center rounded-2xl px-2.5 py-2 min-w-[44px] border transition ${
                      day.active
                        ? "bg-white text-[#ea580c] border-white shadow-sm"
                        : day.isToday
                        ? "bg-white/15 text-white border-dashed border-yellow-200 animate-pulse"
                        : "bg-black/15 text-white/70 border-white/15"
                    }`}
                  >
                    <span className="text-[12px] font-extrabold">
                      {day.dayLabel}
                    </span>
                    {day.active ? (
                      <Flame className="h-4 w-4 fill-[#ff6b35] text-[#ff6b35] mt-0.5" />
                    ) : (
                      <span className="mt-1 h-2.5 w-2.5 rounded-full bg-current opacity-40" />
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Right Interactive Check-in CTA */}
            <div className="lg:col-span-5 flex flex-col items-stretch sm:items-end gap-3">
              <div className="w-full rounded-3xl bg-white/16 backdrop-blur-md border border-white/28 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs font-extrabold">
                  <span>Mục tiêu mốc kế tiếp</span>
                  <span className="rounded-full bg-white/25 px-2.5 py-0.5">
                    {myStreak.nextMilestoneDays
                      ? `Mốc ${myStreak.nextMilestoneDays} ngày`
                      : "Đạt đỉnh 30 ngày!"}
                  </span>
                </div>
                <p className="text-xs text-white/92 leading-relaxed">
                  {myStreak.activeToday
                    ? "Hôm nay ngọn lửa của bạn đã sáng rực! Nộp thêm bài tập hoặc ôn lại feedback để giữ phong độ."
                    : "Nộp bài tập hoặc bấm điểm danh ôn bài ngay hôm nay để nối dài chuỗi ngày không bị đứt!"}
                </p>

                {myStreak.activeToday ? (
                  <div className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-400/95 px-4 py-3 text-sm font-extrabold text-[#064e3b] shadow-sm">
                    <Check className="h-4 w-4 stroke-[3]" />
                    Đã giữ chuỗi hôm nay!
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleDailyCheckIn}
                    disabled={checkingIn}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-4 py-3 text-sm font-extrabold text-[#c2410c] shadow-lg hover:bg-[#fff8eb] hover:-translate-y-0.5 transition cursor-pointer"
                  >
                    <Flame className="h-4 w-4 fill-[#ff6b35] text-[#ff6b35]" />
                    {checkingIn
                      ? "Đang thắp lửa..."
                      : "Điểm danh giữ chuỗi hôm nay!"}
                  </button>
                )}

                <Link
                  href="/student"
                  className="inline-flex w-full items-center justify-center gap-1 text-xs font-extrabold text-white/95 hover:underline"
                >
                  Làm bài tập để tự động cộng chuỗi{" "}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#ff8c24] via-[#ff6b35] to-[#e63946] p-6 sm:p-8 text-white shadow-xl">
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-[12px] font-extrabold uppercase tracking-wider">
                <Trophy className="h-3.5 w-3.5 text-[#fde047]" />
                Bảng vinh danh giữ chuỗi toàn lớp
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-2">
                Chuỗi làm bài &amp; Huy hiệu học sinh
              </h1>
              <p className="text-sm text-white/92 mt-1">
                Theo dõi động lực học tập hàng ngày và vinh danh các học sinh chạm mốc 3, 7, 21 và 30 ngày.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5 shrink-0">
              <div className="rounded-2xl bg-white/18 backdrop-blur-sm border border-white/25 px-4 py-3 text-center">
                <p className="text-2xl font-black">{data.classSummary.topStreak}d</p>
                <p className="text-[12px] font-bold text-white/90">Chuỗi cao nhất</p>
              </div>
              <div className="rounded-2xl bg-white/18 backdrop-blur-sm border border-white/25 px-4 py-3 text-center">
                <p className="text-2xl font-black">
                  {data.classSummary.activeTodayCount}/{data.classSummary.totalStudents}
                </p>
                <p className="text-[12px] font-bold text-white/90">Học hôm nay</p>
              </div>
              <div className="rounded-2xl bg-white/18 backdrop-blur-sm border border-white/25 px-4 py-3 text-center">
                <p className="text-2xl font-black">{data.classSummary.legend30Count}</p>
                <p className="text-[12px] font-bold text-white/90">Mốc 30 ngày</p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 4 MILESTONE BADGES SECTION (3, 7, 21, 30 NGÀY) */}
      <section className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#10243f] flex items-center gap-2">
              <Award className="h-5 w-5 text-[#ff6b35]" />
              Hành trình 4 mốc huy hiệu giữ chuỗi (3 · 7 · 21 · 30 ngày)
            </h2>
            <p className="text-xs font-medium text-[#5c7494]">
              Mỗi ngày nộp bài hoặc ôn tập sẽ thắp sáng 1 ngọn lửa và mở khóa huy hiệu sưu tầm!
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {(
            myStreak?.milestones ?? [
              {
                days: 3 as const,
                id: "t-3",
                title: "Tia Lửa Khởi Động",
                shortTitle: "Chuỗi 3 ngày",
                tagline: "3 ngày liên tiếp làm bài đều đặn — khởi động cực cháy!",
                theme: "amber" as const,
                unlocked: true,
                progressPct: 100,
                daysRemaining: 0,
              },
              {
                days: 7 as const,
                id: "t-7",
                title: "Ngọn Lửa Tuần Lễ",
                shortTitle: "Chuỗi 7 ngày",
                tagline: "Trọn vẹn 1 tuần không bỏ ngày nào — giữ nhịp siêu bền!",
                theme: "coral" as const,
                unlocked: true,
                progressPct: 100,
                daysRemaining: 0,
              },
              {
                days: 21 as const,
                id: "t-21",
                title: "Chiến Binh Thói Quen",
                shortTitle: "Chuỗi 21 ngày",
                tagline: "21 ngày hình thành thói quen vàng chinh phục Band IELTS!",
                theme: "emerald" as const,
                unlocked: true,
                progressPct: 100,
                daysRemaining: 0,
              },
              {
                days: 30 as const,
                id: "t-30",
                title: "Huyền Thoại 30 Ngày",
                shortTitle: "Chuỗi 30 ngày",
                tagline: "30 ngày liên tiếp bất bại — đỉnh cao kỷ luật lớp học!",
                theme: "violet" as const,
                unlocked: true,
                progressPct: 100,
                daysRemaining: 0,
              },
            ]
          ).map((m) => (
            <MilestoneCard key={m.id} item={m} />
          ))}
        </div>

        {/* Bonus Achievement Badges for Student */}
        {myStreak && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
            {myStreak.bonusBadges.map((b) => (
              <BonusBadgePill key={b.id} badge={b} />
            ))}
          </div>
        )}
      </section>

      {/* PLAYFUL LEADERBOARD (TOP 3 PODIUM + FULL TABLE) */}
      <section className="card-soft p-5 sm:p-7 space-y-6 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-[#10243f] flex items-center gap-2">
              <Trophy className="h-5 w-5 text-[#f59e0b]" />
              Bảng xếp hạng giữ chuỗi lâu nhất
            </h2>
            <p className="text-xs font-medium text-[#5c7494]">
              Xếp hạng theo chuỗi ngày liên tiếp hiện tại và kỷ lục giữ chuỗi của từng học sinh.
            </p>
          </div>
          <span className="rounded-full bg-[#fff5eb] border border-[#fed7aa] px-3 py-1 text-xs font-extrabold text-[#c2410c]">
            {data.leaderboard.length} học sinh tham gia
          </span>
        </div>

        {/* Top 3 Podium */}
        {top3.length >= 3 && (
          <div className="grid grid-cols-3 gap-3 sm:gap-5 items-end max-w-2xl mx-auto pt-2">
            <PodiumColumn entry={top3[1]} place={2} />
            <PodiumColumn entry={top3[0]} place={1} />
            <PodiumColumn entry={top3[2]} place={3} />
          </div>
        )}

        {/* Full Ranked List */}
        <div className="space-y-2.5 pt-2">
          {data.leaderboard.map((entry) => (
            <div
              key={entry.studentId}
              className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 transition ${
                entry.isCurrentUser
                  ? "border-2 border-[#ff8c24] bg-[#fff9f0] shadow-xs"
                  : "border-[#e2ecf9] bg-[#fcfdff] hover:border-[#b9d4f7]"
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-black ${
                    entry.rank === 1
                      ? "bg-amber-400 text-[#451a03]"
                      : entry.rank === 2
                      ? "bg-slate-200 text-slate-700"
                      : entry.rank === 3
                      ? "bg-orange-200 text-orange-900"
                      : "bg-[#eef5ff] text-[#4b6584]"
                  }`}
                >
                  #{entry.rank}
                </span>

                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white shadow-xs"
                  style={{ backgroundColor: entry.avatarColor }}
                >
                  {entry.name.trim().slice(0, 1).toUpperCase()}
                </span>

                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-extrabold text-[#10243f] truncate">
                      {entry.name}
                    </p>
                    {entry.isCurrentUser && (
                      <span className="rounded-full bg-[#ff6b35] px-2 py-0.5 text-[12px] font-extrabold text-white">
                        Bạn
                      </span>
                    )}
                    {entry.activeToday && (
                      <span className="hidden sm:inline-flex items-center gap-0.5 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[12px] font-bold text-emerald-700">
                        Hôm nay ✓
                      </span>
                    )}
                  </div>
                  <p className="text-[12px] font-medium text-[#5c7494] truncate">
                    {entry.className} · Kỷ lục: {entry.longestStreak} ngày
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 ml-auto">
                {/* Unlocked Milestone Badges */}
                <div className="hidden sm:flex items-center gap-1">
                  {([3, 7, 21, 30] as const).map((m) => {
                    const has = entry.unlockedMilestones.includes(m);
                    return (
                      <span
                        key={m}
                        title={
                          has
                            ? `Đã đạt huy hiệu ${m} ngày`
                            : `Chưa đạt mốc ${m} ngày`
                        }
                        className={`rounded-full px-2 py-0.5 text-[12px] font-extrabold ${
                          has
                            ? m === 30
                              ? "bg-violet-600 text-white"
                              : m === 21
                              ? "bg-emerald-600 text-white"
                              : m === 7
                              ? "bg-rose-500 text-white"
                              : "bg-amber-400 text-[#451a03]"
                            : "bg-slate-100 text-slate-400"
                        }`}
                      >
                        {m}D
                      </span>
                    );
                  })}
                </div>

                {/* Big Flame Counter */}
                <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#fff3e0] to-[#ffe4cc] border border-[#fdba74] px-3.5 py-1 text-sm font-black text-[#c2410c]">
                  <Flame className="h-4 w-4 fill-[#ff6b35] text-[#ff6b35]" />
                  {entry.currentStreak} ngày
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
