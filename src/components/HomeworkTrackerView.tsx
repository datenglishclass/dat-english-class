"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Filter,
  Plus,
  Trophy,
} from "lucide-react";
import { AssignmentStatusBadge, SkillBadge, isIeltsSkill, scoreText } from "./StatusBadge";
import { DeleteAssignmentButton } from "./DeleteAssignmentButton";
import { EditAssignmentButton } from "./EditAssignmentButton";

interface StudentStatusItem {
  student_assignment_id: string;
  student_id: string;
  student_name: string;
  student_avatar_color: string;
  status: string;
  version_count: number;
  score?: number | null;
  score_total?: number | null;
  score_band?: string | null;
}

interface HomeworkItem {
  id: string;
  class_id: string;
  class_name: string;
  lesson_order_index: number | null;
  lesson_title: string | null;
  week_number: number | null;
  title: string;
  skill: string;
  part_or_task: string;
  due_date: string | null;
  created_at: string;
  total_count: number;
  submitted_count: number;
  not_submitted_count: number;
  pending_grade_count: number;
  completed_count: number;
  not_submitted_students: StudentStatusItem[];
  submitted_students: StudentStatusItem[];
}

interface ClassOption {
  id: string;
  name: string;
  target_band: string | null;
}

export function HomeworkTrackerView() {
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [assignments, setAssignments] = useState<HomeworkItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [classFilter, setClassFilter] = useState("all");
  const [skillFilter, setSkillFilter] = useState("all");
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [selectedWeek, setSelectedWeek] = useState<number | "other" | "all">("all");

  useEffect(() => {
    fetch("/api/homework", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json) {
          setClasses(json.classes || []);
          setAssignments(json.assignments || []);
        }
        setLoading(false);
      });
  }, []);

  const filtered = useMemo(() => {
    return assignments.filter((a) => {
      if (classFilter !== "all" && a.class_id !== classFilter) return false;
      if (skillFilter !== "all" && a.skill !== skillFilter) return false;
      if (onlyMissing && a.not_submitted_count === 0) return false;
      return true;
    });
  }, [assignments, classFilter, skillFilter, onlyMissing]);

  // Group filtered homework by Week (WEEK 1, WEEK 2, ..., and "Bài giao thêm" for unlinked)
  const groupedByWeek = useMemo(() => {
    const map = new Map<
      number | "other",
      {
        key: number | "other";
        label: string;
        items: HomeworkItem[];
        totalSubmitted: number;
        totalAssigned: number;
        totalMissing: number;
      }
    >();

    for (const item of filtered) {
      const key: number | "other" =
        item.week_number !== null ? item.week_number : "other";
      const existing = map.get(key) ?? {
        key,
        label: key === "other" ? "Bài giao thêm (Chưa gắn tuần)" : `Tuần ${key}`,
        items: [],
        totalSubmitted: 0,
        totalAssigned: 0,
        totalMissing: 0,
      };
      existing.items.push(item);
      existing.totalSubmitted += item.submitted_count;
      existing.totalAssigned += item.total_count;
      existing.totalMissing += item.not_submitted_count;
      map.set(key, existing);
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.key === "other") return 1;
      if (b.key === "other") return -1;
      return a.key - b.key;
    });
  }, [filtered]);

  const visibleWeeks = useMemo(() => {
    if (selectedWeek === "all") return groupedByWeek;
    return groupedByWeek.filter((w) => w.key === selectedWeek);
  }, [groupedByWeek, selectedWeek]);

  function jumpToWeek(weekKey: number | "other" | "all") {
    setSelectedWeek(weekKey);
    if (weekKey !== "all") {
      requestAnimationFrame(() => {
        const el = document.getElementById(`homework-week-${String(weekKey)}`);
        el?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  }

  const stats = useMemo(() => {
    let totalAssigned = 0;
    let submitted = 0;
    let missing = 0;
    let pendingGrade = 0;
    for (const a of filtered) {
      totalAssigned += a.total_count;
      submitted += a.submitted_count;
      missing += a.not_submitted_count;
      pendingGrade += a.pending_grade_count;
    }
    return { totalAssigned, submitted, missing, pendingGrade };
  }, [filtered]);

  const defaultAssignClassId =
    classFilter !== "all" ? classFilter : classes[0]?.id || "";

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="hero-aqua-gradient rounded-3xl p-6 text-white shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-white/90">
            Theo dõi bài tập về nhà theo tuần
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-1">
            Bảng theo dõi bài tập
          </h1>
          <p className="text-sm text-white/90 font-medium mt-1">
            Nắm ngay ai chưa làm, ai đã nộp và bài nào đang chờ chấm theo từng tuần học.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <Link
            href="/teacher/leaderboard"
            className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-4 py-2.5 text-sm font-extrabold text-[#10243f] shadow-md hover:bg-white transition"
          >
            <Trophy className="h-4 w-4 text-[#ff6b35]" />
            Xếp hạng chuỗi
          </Link>
          {defaultAssignClassId && (
            <Link
              href={`/teacher/classes/${defaultAssignClassId}/assignments/new`}
              className="btn-tangerine inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-extrabold"
            >
              <Plus className="h-4 w-4" />
              Giao bài tập mới
            </Link>
          )}
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card-soft p-4">
          <p className="text-[12px] font-extrabold uppercase tracking-wider text-[#5c7b8c]">
            Tổng đợt bài tập
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#163242]">
            {filtered.length}
          </p>
        </div>
        <div className="card-soft p-4 border-emerald-200/80 bg-emerald-50/35">
          <p className="text-[12px] font-extrabold uppercase tracking-wider text-emerald-700">
            Đã làm / Đã nộp
          </p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-800">
            {stats.submitted}
            <span className="text-sm font-bold text-emerald-700/70">
              /{stats.totalAssigned}
            </span>
          </p>
        </div>
        <div className="card-soft p-4 border-red-200/80 bg-red-50/35">
          <p className="text-[12px] font-extrabold uppercase tracking-wider text-red-700">
            Chưa làm
          </p>
          <p className="mt-1 text-2xl font-extrabold text-red-700">
            {stats.missing}
          </p>
        </div>
        <div className="card-soft p-4 border-orange-200/80 bg-orange-50/35">
          <p className="text-[12px] font-extrabold uppercase tracking-wider text-orange-700">
            Chờ chấm / KT lại
          </p>
          <p className="mt-1 text-2xl font-extrabold text-orange-800">
            {stats.pendingGrade}
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="card-soft px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#527182]">
            <Filter className="h-3.5 w-3.5" /> Lọc:
          </span>
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="pill-input px-3.5 py-1.5 text-xs font-bold bg-white"
          >
            <option value="all">Tất cả lớp học ({classes.length})</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={skillFilter}
            onChange={(e) => setSkillFilter(e.target.value)}
            className="pill-input px-3.5 py-1.5 text-xs font-bold bg-white"
          >
            <option value="all">Tất cả kỹ năng</option>
            <option value="speaking">Speaking</option>
            <option value="writing">Writing</option>
            <option value="reading">Reading</option>
            <option value="listening">Listening</option>
          </select>

          <label className="inline-flex items-center gap-2 rounded-full bg-[#f4fbfb] border border-[#cdeaea] px-3.5 py-1.5 text-xs font-bold text-[#163242] cursor-pointer">
            <input
              type="checkbox"
              checked={onlyMissing}
              onChange={(e) => setOnlyMissing(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#ff9f38]"
            />
            Chỉ hiện bài còn học sinh chưa làm
          </label>
        </div>

        {/* Clickable WEEK Quick-Jump Strip */}
        {groupedByWeek.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 w-full pt-2.5 border-t border-[#e5eefb]">
            <span className="text-[12px] font-extrabold uppercase tracking-wider text-[#5c7494] mr-1">
              Chuyển nhanh tuần:
            </span>
            <button
              type="button"
              onClick={() => jumpToWeek("all")}
              className={`rounded-full px-3 py-1 text-xs font-extrabold transition cursor-pointer ${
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
                  key={`jump-${String(week.key)}`}
                  type="button"
                  onClick={() => jumpToWeek(active ? "all" : week.key)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold transition cursor-pointer ${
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
                  {week.totalMissing > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[12px] font-extrabold ${
                        active
                          ? "bg-white/25 text-white"
                          : "bg-red-50 text-red-700 border border-red-200"
                      }`}
                    >
                      {week.totalMissing} chưa làm
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Week-grouped Homework Sections */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="card-soft h-48 animate-pulse bg-white/70" />
          ))}
        </div>
      ) : visibleWeeks.length === 0 ? (
        <div className="card-soft p-10 text-center space-y-2">
          <ClipboardCheck className="mx-auto h-10 w-10 text-[#2ec4b6]" />
          <p className="text-sm font-extrabold text-[#163242]">
            Không có bài tập nào khớp bộ lọc hiện tại.
          </p>
          {selectedWeek !== "all" && (
            <button
              type="button"
              onClick={() => jumpToWeek("all")}
              className="mt-2 inline-flex items-center gap-1 rounded-full bg-[#eef5ff] px-4 py-1.5 text-xs font-extrabold text-[#256fe5] cursor-pointer"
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
                id={`homework-week-${String(week.key)}`}
                className="space-y-3 scroll-mt-24"
              >
                {/* Clickable Week Divider Header */}
                <button
                  type="button"
                  onClick={() => jumpToWeek(isFocused ? "all" : week.key)}
                  className={`group w-full flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
                    isFocused
                      ? "bg-[#eef5ff] border-[#9ec5fe] shadow-xs"
                      : "bg-white/80 border-transparent hover:bg-white hover:border-[#cfe0f4] hover:shadow-xs"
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
                      {week.totalSubmitted}/{week.totalAssigned} lượt đã làm
                    </span>
                    {week.totalMissing > 0 && (
                      <span className="rounded-full bg-red-50 border border-red-200 px-2.5 py-0.5 text-red-700">
                        {week.totalMissing} chưa làm
                      </span>
                    )}
                  </div>
                </button>

              {/* Homework Cards inside this Week */}
              <div className="space-y-3.5">
                {week.items.map((hw) => {
                  const pct =
                    hw.total_count > 0
                      ? Math.round((hw.submitted_count / hw.total_count) * 100)
                      : 0;
                  return (
                    <div key={hw.id} className="card-soft p-5 space-y-4">
                      {/* Card Top Row */}
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/teacher/classes/${hw.class_id}`}
                              className="rounded-full bg-[#eef9f9] border border-[#cdeaea] px-2.5 py-0.5 text-[12px] font-extrabold text-[#163242] hover:border-[#2ec4b6]"
                            >
                              {hw.class_name}
                            </Link>
                            <SkillBadge
                              skill={hw.skill}
                              partOrTask={hw.part_or_task}
                            />
                            {hw.lesson_order_index !== null && (
                              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[12px] font-bold text-slate-600">
                                Buổi {hw.lesson_order_index}
                              </span>
                            )}
                            {hw.due_date && (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#5c7b8c]">
                                <Calendar className="h-3.5 w-3.5" />
                                Hạn: {hw.due_date}
                              </span>
                            )}
                          </div>
                          <h3 className="text-base font-extrabold text-[#163242]">
                            {hw.title}
                          </h3>
                        </div>

                        {/* Compact Completion Progress */}
                        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 shrink-0">
                          <div className="w-36">
                            <div className="flex items-center justify-between text-[12px] font-extrabold text-[#355464] mb-1">
                              <span>Tiến độ nộp</span>
                              <span>
                                {hw.submitted_count}/{hw.total_count} ({pct}%)
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-[#e5f3f3] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#2ec4b6] transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                          <div className="flex items-start gap-2">
                            <EditAssignmentButton
                              assignmentId={hw.id}
                              title={hw.title}
                              onSaved={(saved) =>
                                setAssignments((list) =>
                                  list.map((a) =>
                                    a.id === hw.id
                                      ? {
                                          ...a,
                                          title: saved.title,
                                          due_date: saved.dueDate,
                                          part_or_task: saved.partOrTask,
                                        }
                                      : a
                                  )
                                )
                              }
                            />
                            <DeleteAssignmentButton
                              assignmentId={hw.id}
                              title={hw.title}
                              assignedCount={hw.total_count}
                              workCount={hw.submitted_count}
                              onDeleted={() =>
                                setAssignments((list) => list.filter((a) => a.id !== hw.id))
                              }
                            />
                          </div>
                        </div>
                      </div>

                      {/* Two Clear Buckets: CHƯA LÀM vs ĐÃ LÀM */}
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-2 border-t border-[#ebf6f6]">
                        {/* Left: CHƯA LÀM */}
                        <div className="rounded-2xl border border-red-200/80 bg-red-50/30 p-3.5 space-y-2">
                          <p className="text-xs font-extrabold text-red-700 flex items-center gap-1.5">
                            <AlertCircle className="h-3.5 w-3.5" />
                            Chưa làm ({hw.not_submitted_students.length})
                          </p>
                          {hw.not_submitted_students.length === 0 ? (
                            <p className="text-xs font-bold text-emerald-700 flex items-center gap-1.5 py-1">
                              <CheckCircle2 className="h-4 w-4" />
                              Cả lớp đã nộp đủ bài này!
                            </p>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              {hw.not_submitted_students.map((s) => (
                                <Link
                                  key={s.student_assignment_id}
                                  href={
                                    isIeltsSkill(hw.skill)
                                      ? `/teacher/classes/${hw.class_id}/students/${s.student_id}`
                                      : `/teacher/grading/${s.student_assignment_id}`
                                  }
                                  title={isIeltsSkill(hw.skill) ? "Hồ sơ học sinh" : "Mở trang chấm / ghi feedback trực tiếp"}
                                  className="inline-flex items-center gap-2 rounded-full bg-white border border-red-200 px-3 py-1 text-xs font-bold text-[#163242] hover:border-red-400 transition"
                                >
                                  <span
                                    className="flex h-5 w-5 items-center justify-center rounded-full text-[12px] font-extrabold text-white"
                                    style={{
                                      backgroundColor: s.student_avatar_color,
                                    }}
                                  >
                                    {s.student_name.slice(0, 1).toUpperCase()}
                                  </span>
                                  <span>{s.student_name}</span>
                                </Link>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Right: ĐÃ LÀM */}
                        <div className="rounded-2xl border border-[#d8eeee] bg-[#f7fcfc] p-3.5 space-y-2">
                          <p className="text-xs font-extrabold text-[#0f766e] flex items-center gap-1.5">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Đã làm ({hw.submitted_students.length})
                          </p>
                          {hw.submitted_students.length === 0 ? (
                            <p className="text-xs text-[#6b8796] py-1">
                              Chưa có học sinh nào nộp bài.
                            </p>
                          ) : (
                            <div className="space-y-1.5">
                              {hw.submitted_students.map((s) => (
                                <Link
                                  key={s.student_assignment_id}
                                  href={
                                    isIeltsSkill(hw.skill)
                                      ? `/teacher/classes/${hw.class_id}/students/${s.student_id}`
                                      : `/teacher/grading/${s.student_assignment_id}`
                                  }
                                  className="flex items-center justify-between gap-2 rounded-xl bg-white border border-[#e0f0f0] px-3 py-1.5 hover:border-[#2ec4b6] transition"
                                >
                                  <span className="flex items-center gap-2 min-w-0">
                                    <span
                                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-extrabold text-white"
                                      style={{
                                        backgroundColor: s.student_avatar_color,
                                      }}
                                    >
                                      {s.student_name.slice(0, 1).toUpperCase()}
                                    </span>
                                    <span className="truncate text-xs font-bold text-[#163242]">
                                      {s.student_name}
                                    </span>
                                    {s.version_count > 1 && (
                                      <span className="rounded bg-cyan-50 px-1.5 py-0.5 text-[12px] font-extrabold text-teal-800">
                                        V{s.version_count}
                                      </span>
                                    )}
                                  </span>
                                  {isIeltsSkill(hw.skill) && scoreText(s) ? (
                                    <span className="shrink-0 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-extrabold text-emerald-700">
                                      {scoreText(s)}
                                    </span>
                                  ) : (
                                    <AssignmentStatusBadge status={s.status} />
                                  )}
                                </Link>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
