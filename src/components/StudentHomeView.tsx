"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Filter,
  Flame,
  KeyRound,
  MessageSquareHeart,
  Trophy,
} from "lucide-react";
import { AssignmentStatusBadge, SkillBadge, scoreText } from "./StatusBadge";

interface StudentAssignmentCard {
  student_assignment_id: string;
  status: string;
  class_name: string;
  lesson_order_index: number | null;
  lesson_title: string | null;
  week_number: number | null;
  title: string;
  skill: string;
  part_or_task: string;
  due_date: string | null;
  make_copy_per_student?: number;
  score?: number | null;
  score_total?: number | null;
  score_band?: string | null;
  version_count: number;
  latest_goal: string | null;
  latest_feedback_sent_at: string | null;
  latest_recheck_outcome: string | null;
}

interface StudentHomePayload {
  student: { id: string; name: string; email: string };
  classes: Array<{
    id: string;
    name: string;
    target_band: string | null;
    schedule_label: string;
    teacher_name: string;
  }>;
  toSubmit: StudentAssignmentCard[];
  needsRevision: StudentAssignmentCard[];
  submittedAndDone: StudentAssignmentCard[];
  sentFeedbackCount: number;
  streakSummary: {
    currentStreak: number;
    longestStreak: number;
    activeToday: boolean;
    nextMilestoneDays: number | null;
    daysToNextMilestone: number;
  } | null;
  allItems: StudentAssignmentCard[];
}

function getStatusPriority(status: string): number {
  switch (status) {
    case "revision_requested":
      return 0;
    case "not_submitted":
      return 1;
    case "pending_recheck":
      return 2;
    case "pending_feedback":
      return 3;
    default:
      return 4;
  }
}

export function StudentHomeView() {
  const [data, setData] = useState<StudentHomePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [inviteCode, setInviteCode] = useState("");
  const [joinMsg, setJoinMsg] = useState("");
  const [joining, setJoining] = useState(false);

  const [statusFilter, setStatusFilter] = useState<"all" | "action" | "done">(
    "all"
  );
  const [selectedWeek, setSelectedWeek] = useState<number | "other" | "all">(
    "all"
  );

  const loadHome = useCallback(async () => {
    const res = await fetch("/api/student/home", { cache: "no-store" });
    if (res.ok) {
      setData(await res.json());
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadHome();
  }, [loadHome]);

  async function handleJoinClass(e: React.FormEvent) {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    setJoining(true);
    setJoinMsg("");
    const res = await fetch("/api/invites/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inviteCode: inviteCode.trim() }),
    });
    const json = await res.json();
    setJoining(false);
    if (!res.ok) {
      setJoinMsg(json.error || "Mã mời không hợp lệ.");
      return;
    }
    setInviteCode("");
    setJoinMsg(`Đã tham gia lớp ${json.joinedClass.name}!`);
    await loadHome();
  }

  const filteredItems = useMemo(() => {
    const all = data?.allItems ?? [];
    return all.filter((item) => {
      if (statusFilter === "action") {
        return (
          item.status === "not_submitted" ||
          item.status === "revision_requested"
        );
      }
      if (statusFilter === "done") {
        return (
          item.status === "pending_feedback" ||
          item.status === "pending_recheck" ||
          item.status === "completed"
        );
      }
      return true;
    });
  }, [data, statusFilter]);

  const groupedByWeek = useMemo(() => {
    const map = new Map<
      number | "other",
      {
        key: number | "other";
        label: string;
        items: StudentAssignmentCard[];
        actionCount: number;
        doneCount: number;
      }
    >();

    for (const item of filteredItems) {
      const key: number | "other" =
        item.week_number !== null ? item.week_number : "other";
      const existing = map.get(key) ?? {
        key,
        label:
          key === "other" ? "Bài giao thêm (Chưa gắn tuần)" : `Tuần ${key}`,
        items: [],
        actionCount: 0,
        doneCount: 0,
      };
      existing.items.push(item);
      if (
        item.status === "not_submitted" ||
        item.status === "revision_requested"
      ) {
        existing.actionCount += 1;
      } else {
        existing.doneCount += 1;
      }
      map.set(key, existing);
    }

    return Array.from(map.values())
      .map((group) => ({
        ...group,
        items: [...group.items].sort(
          (a, b) => getStatusPriority(a.status) - getStatusPriority(b.status)
        ),
      }))
      .sort((a, b) => {
        if (a.key === "other") return 1;
        if (b.key === "other") return -1;
        // Newest week first: this week's work is what students open the app for.
        return b.key - a.key;
      });
  }, [filteredItems]);

  // Everything still waiting on the student: revisions first, then nearest deadline.
  const todoItems = useMemo(() => {
    const all = data?.allItems ?? [];
    return all
      .filter(
        (item) =>
          item.status === "revision_requested" || item.status === "not_submitted"
      )
      .sort(
        (a, b) =>
          getStatusPriority(a.status) - getStatusPriority(b.status) ||
          (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999")
      );
  }, [data]);

  const visibleWeeks = useMemo(() => {
    if (selectedWeek === "all") return groupedByWeek;
    return groupedByWeek.filter((w) => w.key === selectedWeek);
  }, [groupedByWeek, selectedWeek]);

  function jumpToWeek(weekKey: number | "other" | "all") {
    setSelectedWeek(weekKey);
    if (weekKey !== "all") {
      requestAnimationFrame(() => {
        const el = document.getElementById(`student-week-${String(weekKey)}`);
        el?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  }

  if (loading || !data) {
    return (
      <div className="space-y-4 max-w-4xl mx-auto">
        <div className="h-32 rounded-3xl bg-white/70 animate-pulse" />
        <div className="h-48 rounded-3xl bg-white/70 animate-pulse" />
      </div>
    );
  }

  const streak = data.streakSummary;
  const totalActionNeeded = data.needsRevision.length + data.toSubmit.length;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Dedicated Assignments Hero with Quick Links to Feedback & Streak */}
      <div className="hero-aqua-gradient rounded-3xl p-4 sm:p-7 text-white shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-white/90">
            <span className="noel:hidden">Chào</span>
            <span className="hidden noel:inline">Giáng sinh an lành,</span> {data.student.name}
          </p>
          <h1 className="text-xl sm:text-3xl font-extrabold tracking-tight mt-1">
            Bài tập theo tuần của bạn
          </h1>
          <div className="mt-2.5 sm:mt-3 flex flex-wrap gap-2">
            {data.classes.map((c) => (
              <span
                key={c.id}
                className="rounded-full bg-white/92 px-3 py-1 text-xs font-extrabold text-[#163242]"
              >
                {c.name}
                {c.target_band ? ` · Band ${c.target_band}` : ""}
              </span>
            ))}
          </div>
        </div>

        {/* Playful Mini Streak & Feedback Shortcuts */}
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5">
          {streak && (
            <Link
              href="/student/streak"
              className="group inline-flex min-h-12 items-center gap-2 rounded-2xl bg-gradient-to-r from-[#ff9f1c] to-[#ff6b35] px-3 sm:px-4 py-2 sm:py-2.5 text-white shadow-md hover:-translate-y-0.5 transition"
            >
              <Flame className="h-5 w-5 shrink-0 fill-[#fff3b0] text-[#fff3b0] animate-flame-wiggle" />
              <div className="leading-tight min-w-0">
                <p className="text-xs font-extrabold">
                  Chuỗi {streak.currentStreak} ngày
                </p>
                <p className="text-[12px] font-bold text-white/90">
                  {streak.nextMilestoneDays
                    ? `Còn ${streak.daysToNextMilestone} ngày → ${streak.nextMilestoneDays}d`
                    : "Huyền thoại 30 ngày!"}
                </p>
              </div>
              <Trophy className="hidden sm:block h-4 w-4 text-[#fff3b0] ml-0.5" />
            </Link>
          )}

          <Link
            href="/student/feedback"
            className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-white/95 px-3 sm:px-4 py-2 sm:py-2.5 text-xs font-extrabold text-[#10243f] shadow-md hover:bg-white hover:-translate-y-0.5 transition ${
              streak ? "" : "col-span-2"
            }`}
          >
            <MessageSquareHeart className="h-4 w-4 shrink-0 text-[#2eb872]" />
            <span className="whitespace-nowrap">
              <span className="hidden sm:inline">Xem </span>Feedback ({data.sentFeedbackCount})
            </span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" />
          </Link>
        </div>
      </div>

      {/* What to do right now: the reason most students open the app */}
      <section
        aria-labelledby="student-todo-heading"
        className="card-soft bg-white p-4 sm:p-5"
      >
        <div className="flex items-center justify-between gap-3">
          <h2
            id="student-todo-heading"
            className="text-base sm:text-lg font-extrabold text-[#163242]"
          >
            Việc cần làm ngay
            {todoItems.length > 0 && (
              <span className="ml-2 rounded-full bg-amber-100 px-2.5 py-0.5 align-middle text-xs font-extrabold text-amber-900">
                {todoItems.length}
              </span>
            )}
          </h2>
          {todoItems.length > 3 && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter("action");
                setSelectedWeek("all");
                requestAnimationFrame(() =>
                  document
                    .getElementById("student-assignment-list")
                    ?.scrollIntoView({ behavior: "smooth", block: "start" })
                );
              }}
              className="text-sm font-bold text-[#256fe5] hover:underline cursor-pointer"
            >
              Xem cả {todoItems.length} bài
            </button>
          )}
        </div>

        {todoItems.length === 0 ? (
          <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-emerald-800">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-[#2eb872]" />
            Em đã nộp hết bài rồi. Thầy cô chấm xong sẽ có feedback ở đây.
          </p>
        ) : (
          <ul className="mt-3 space-y-2.5">
            {todoItems.slice(0, 3).map((item) => {
              const isRevision = item.status === "revision_requested";
              return (
                <li key={`todo-${item.student_assignment_id}`}>
                  <Link
                    href={`/student/assignments/${item.student_assignment_id}`}
                    className={`flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border p-3.5 transition ${
                      isRevision
                        ? "border-amber-300 bg-amber-50/60 hover:border-amber-500"
                        : "border-[#cfe2ff] bg-white hover:border-[#256fe5]"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <SkillBadge
                          skill={item.skill}
                          partOrTask={item.part_or_task}
                        />
                        <AssignmentStatusBadge status={item.status} />
                      </div>
                      <p className="mt-1.5 text-[15px] font-extrabold text-[#163242] leading-snug">
                        {item.title}
                      </p>
                      {item.due_date && (
                        <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#527182]">
                          <Calendar className="h-3.5 w-3.5" />
                          Hạn: {item.due_date}
                        </p>
                      )}
                    </div>
                    <span
                      className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-5 text-sm font-extrabold ${
                        isRevision
                          ? "bg-amber-700 text-white"
                          : "btn-tangerine"
                      }`}
                    >
                      {isRevision ? "Nộp bản sửa" : "Nộp bài"}
                      <ArrowRight className="h-4 w-4" />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Filter + Clickable WEEK Quick-Jump Strip (mirrors Teacher Homework UX!) */}
      <div
        id="student-assignment-list"
        className="card-soft px-4 py-3.5 space-y-3 bg-white scroll-mt-24"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="-mx-1 flex w-full items-center gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] sm:mx-0 sm:w-auto sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
            <span className="hidden sm:inline-flex items-center gap-1 text-xs font-extrabold text-[#527182] mr-1">
              <Filter className="h-3.5 w-3.5" /> Trạng thái:
            </span>
            {(
              [
                { id: "all", label: `Tất cả (${data.allItems.length})` },
                { id: "action", label: `Cần làm / Sửa (${totalActionNeeded})` },
                {
                  id: "done",
                  label: `Đã nộp (${data.submittedAndDone.length})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.id);
                  setSelectedWeek("all");
                }}
                className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-2.5 sm:py-1 text-xs font-extrabold transition cursor-pointer ${
                  statusFilter === tab.id
                    ? "bg-[#10243f] text-white shadow-xs"
                    : "bg-[#f3f8ff] text-[#4b6584] border border-[#dce8f8] hover:border-[#256fe5]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Clickable WEEK Pills */}
        {groupedByWeek.length > 0 && (
          <div className="-mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pt-2.5 pb-0.5 border-t border-[#e5eefb] [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
            <span className="hidden sm:inline text-[12px] font-extrabold uppercase tracking-wider text-[#5c7494] mr-1">
              Chuyển nhanh tuần:
            </span>
            <button
              type="button"
              onClick={() => jumpToWeek("all")}
              className={`shrink-0 whitespace-nowrap rounded-full px-3 py-2.5 sm:py-1 text-xs font-extrabold transition cursor-pointer ${
                selectedWeek === "all"
                  ? "bg-[#10243f] text-white shadow-xs"
                  : "bg-[#f3f8ff] text-[#4b6584] border border-[#dce8f8] hover:border-[#256fe5]"
              }`}
            >
              Tất cả ({groupedByWeek.length})
            </button>

            {groupedByWeek.map((week) => {
              const active = selectedWeek === week.key;
              return (
                <button
                  key={`stu-jump-${String(week.key)}`}
                  type="button"
                  onClick={() => jumpToWeek(active ? "all" : week.key)}
                  className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full px-3 py-2.5 sm:py-1 text-xs font-extrabold transition cursor-pointer ${
                    active
                      ? "bg-[#256fe5] text-white shadow-xs"
                      : "bg-white text-[#10243f] border border-[#dce8f8] hover:border-[#256fe5] hover:bg-[#f4f9ff]"
                  }`}
                >
                  <span>{week.label}</span>
                  <span
                    className={`text-[12px] font-bold ${
                      active ? "text-white/90" : "text-[#5c7494]"
                    }`}
                  >
                    ({week.items.length})
                  </span>
                  {week.actionCount > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[12px] font-extrabold ${
                        active
                          ? "bg-white/25 text-white"
                          : "bg-amber-50 text-amber-800 border border-amber-200"
                      }`}
                    >
                      {week.actionCount} cần làm
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Week-Grouped Student Assignments */}
      {visibleWeeks.length === 0 ? (
        <div className="card-soft p-10 text-center space-y-2.5 bg-white">
          <CheckCircle2 className="mx-auto h-10 w-10 text-[#2eb872]" />
          <p className="text-sm font-extrabold text-[#163242]">
            {statusFilter === "action"
              ? "Tuyệt vời! Bạn đã hoàn thành toàn bộ bài cần làm."
              : "Chưa có bài tập nào khớp bộ lọc hiện tại."}
          </p>
          {selectedWeek !== "all" && (
            <button
              type="button"
              onClick={() => jumpToWeek("all")}
              className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#eef5ff] px-4 py-1.5 text-xs font-extrabold text-[#256fe5] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Xem lại tất cả các tuần
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {visibleWeeks.map((week) => {
            const isFocused = selectedWeek === week.key;
            return (
              <section
                key={String(week.key)}
                id={`student-week-${String(week.key)}`}
                className="space-y-3 scroll-mt-24"
              >
                {/* Clickable WEEK Header Bar */}
                <button
                  type="button"
                  onClick={() => jumpToWeek(isFocused ? "all" : week.key)}
                  className={`group w-full flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
                    isFocused
                      ? "bg-[#eef5ff] border-[#9ec5fe] shadow-xs"
                      : "bg-white/85 border-transparent hover:bg-white hover:border-[#cfe0f4] hover:shadow-xs"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-extrabold tracking-wide text-white transition ${
                        isFocused
                          ? "bg-[#256fe5]"
                          : "bg-[#163242] group-hover:bg-[#256fe5]"
                      }`}
                    >
                      {week.label}
                      {isFocused ? (
                        <ArrowLeft className="h-3 w-3" />
                      ) : (
                        <ArrowRight className="h-3 w-3 opacity-80 group-hover:translate-x-0.5 transition-transform" />
                      )}
                    </span>
                    <span className="text-xs font-bold text-[#527182]">
                      {week.items.length} bài tập
                    </span>
                    <span className="hidden sm:inline text-[12px] font-semibold text-[#256fe5] opacity-85 group-hover:opacity-100">
                      {isFocused
                        ? "Đang xem riêng tuần này · Bấm để xem tất cả"
                        : "Bấm để chuyển tới bài tập tuần này"}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-xs font-extrabold">
                    <span className="text-emerald-700">
                      {week.doneCount}/{week.items.length} đã nộp
                    </span>
                    {week.actionCount > 0 && (
                      <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-amber-800">
                        {week.actionCount} cần làm / sửa
                      </span>
                    )}
                  </div>
                </button>

                {/* Assignment Cards inside this Week */}
                <div className="space-y-3">
                  {week.items.map((item) => {
                    const isRevision = item.status === "revision_requested";
                    const isTodo = item.status === "not_submitted";
                    return (
                      <Link
                        key={item.student_assignment_id}
                        href={`/student/assignments/${item.student_assignment_id}`}
                        className={`block card-soft p-4 sm:p-5 transition ${
                          isRevision
                            ? "border-2 border-amber-300 bg-amber-50/35 hover:border-[#ff9f38]"
                            : isTodo
                            ? "border border-[#cfe2ff] bg-white hover:border-[#256fe5]"
                            : "bg-white hover:border-[#256fe5]"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <SkillBadge
                              skill={item.skill}
                              partOrTask={item.part_or_task}
                            />
                            {item.lesson_order_index !== null && (
                              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[12px] font-bold text-slate-600">
                                Buổi {item.lesson_order_index}
                              </span>
                            )}
                            {item.version_count > 1 && (
                              <span className="rounded-full bg-[#eef5ff] px-2 py-0.5 text-[12px] font-extrabold text-[#256fe5]">
                                Phiên bản V{item.version_count}
                              </span>
                            )}
                          </div>
                          {scoreText(item) ? (
                            <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-extrabold text-emerald-700">
                              {scoreText(item)}
                            </span>
                          ) : (
                            <AssignmentStatusBadge status={item.status} />
                          )}
                        </div>

                        <h3 className="mt-2.5 text-base font-extrabold text-[#163242]">
                          {item.title}
                        </h3>

                        <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#5c7b8c]">
                          <span>{item.class_name}</span>
                          {item.due_date && (
                            <span className="inline-flex items-center gap-1 font-semibold">
                              <Calendar className="h-3.5 w-3.5" />
                              Hạn: {item.due_date}
                            </span>
                          )}
                          {item.skill === "writing" &&
                            item.make_copy_per_student === 1 && (
                              <span className="inline-flex items-center gap-1 font-bold text-[#256fe5]">
                                <FileText className="h-3.5 w-3.5" />
                                Bản sao Google Docs riêng
                              </span>
                            )}
                        </div>

                        {isRevision && item.latest_goal && (
                          <p className="mt-2.5 rounded-2xl bg-white border border-amber-200 p-3 text-xs font-semibold text-[#163242] flex items-start gap-2">
                            <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                            <span>
                              <span className="text-[#c25e00] font-extrabold">
                                Yêu cầu sửa:{" "}
                              </span>
                              {item.latest_goal}
                            </span>
                          </p>
                        )}

                        <div className="mt-3 flex items-center justify-end">
                          <span
                            className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold ${
                              isRevision
                                ? "bg-amber-700 text-white"
                                : isTodo
                                ? "btn-tangerine"
                                : "bg-[#eef5ff] text-[#256fe5]"
                            }`}
                          >
                            {isRevision ? (
                              <>
                                Mở &amp; Nộp bản sửa
                                <ArrowRight className="h-3.5 w-3.5" />
                              </>
                            ) : isTodo ? (
                              <>
                                <ClipboardCheck className="h-3.5 w-3.5" />
                                Nộp bài ngay
                                <ArrowRight className="h-3.5 w-3.5" />
                              </>
                            ) : (
                              <>
                                Xem bài nộp
                                <ArrowRight className="h-3.5 w-3.5" />
                              </>
                            )}
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Join Class by Invite Code */}
      <div className="card-soft p-5 bg-white">
        <form
          onSubmit={handleJoinClass}
          className="flex flex-col sm:flex-row sm:items-center gap-3"
        >
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#163242]">
            <KeyRound className="h-4 w-4 text-[#256fe5]" />
            Tham gia lớp mới bằng mã mời:
          </div>
          <input
            type="text"
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value)}
            placeholder="Nhập mã lớp (VD: DAT-70T24)"
            className="pill-input flex-1 px-3.5 py-2.5 sm:py-2 text-sm uppercase font-bold"
          />
          <button
            type="submit"
            disabled={joining}
            className="btn-mint rounded-full px-4 py-2 text-xs font-extrabold cursor-pointer"
          >
            {joining ? "Đang vào..." : "Tham gia lớp"}
          </button>
        </form>
        {joinMsg && (
          <p className="mt-2 text-xs font-bold text-[#0f766e]">{joinMsg}</p>
        )}
      </div>
    </div>
  );
}
