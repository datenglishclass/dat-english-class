"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Copy,
  ExternalLink,
  Filter,
  Plus,
  Sparkles,
  UserPlus,
  Users,
  X,
  BarChart3,
} from "lucide-react";
import {
  AssignmentStatusBadge,
  LessonStatusBadge,
  SkillBadge,
  isIeltsTask,
  scoreText,
} from "./StatusBadge";
import type { LessonStatus } from "@/lib/types";
import { vnDay } from "@/lib/vocab/shared";
import { BulkStudentsModal } from "@/components/BulkStudentsModal";
import { BulkTaughtBar } from "@/components/BulkTaughtBar";
import { DangerZone } from "@/components/DangerZone";
import { DeleteAssignmentButton } from "@/components/DeleteAssignmentButton";
import { EditAssignmentButton } from "@/components/EditAssignmentButton";
import { RlAssignModal, RlTrackPanel } from "@/components/ReadingListening";
import { StrengthsTab } from "@/components/StrengthsTab";

/** What the teacher can do next with one student's assignment. */
function gradingAction(status: string): { primary: boolean; label: string } {
  return {
    primary: status === "pending_feedback" || status === "pending_recheck",
    label:
      status === "pending_recheck"
        ? "Kiểm tra bản sửa"
        : status === "pending_feedback"
        ? "Chấm & Feedback"
        : status === "not_submitted"
        ? "Ghi feedback trực tiếp"
        : "Xem bài & lịch sử",
  };
}

interface ClassLesson {
  id: string;
  order_index: number;
  title: string;
  skill: string;
  objectives: string;
  homework_suggestion: string;
  materials_url: string;
  materials_label: string;
  status: LessonStatus;
  taught_date: string | null;
  teacher_private_note: string;
  review_needed_note: string;
  review_target_lesson_id: string | null;
  review_target_lesson_title: string | null;
  review_needs_scheduling: number;
  history_locked: number;
  track?: string;
}

interface StudentRow {
  id: string;
  name: string;
  email: string;
  avatar_color: string;
  target_band: string | null;
  pending_feedback_count: number;
  pending_recheck_count: number;
  revision_requested_count: number;
  completed_count: number;
}

interface AssignmentRow {
  id: string;
  title: string;
  prompt: string;
  skill: string;
  part_or_task: string;
  due_date: string | null;
  lesson_title: string | null;
  single_student_name: string | null;
}

interface TrackingRow {
  student_assignment_id: string;
  assignment_id: string;
  student_id: string;
  student_name: string;
  student_avatar_color: string;
  assignment_title: string;
  skill: string;
  score?: number | null;
  score_total?: number | null;
  ielts_test_id?: string;
  score_band?: string | null;
  part_or_task: string;
  due_date: string | null;
  status: string;
  version_count: number;
  latest_feedback_status: string | null;
}

interface ClassDetailResponse {
  classInfo: {
    id: string;
    name: string;
    target_band: string | null;
    schedule_label: string;
    invite_code: string;
    curriculum_name: string | null;
    curriculum_is_demo: number;
    rl_curriculum_id: string | null;
    rl_curriculum_name: string | null;
    rl_lessons_per_week: number | null;
    ielts_class_code: string;
  };
  lastTaughtLesson: ClassLesson | null;
  nextLesson: ClassLesson | null;
  reviewItems: ClassLesson[];
  actionItems: TrackingRow[];
  lessons: ClassLesson[];
  rlLessons: ClassLesson[];
  students: StudentRow[];
  assignments: AssignmentRow[];
  trackingRows: TrackingRow[];
}

export function ClassDetailView({ classId }: { classId: string }) {
  const [data, setData] = useState<ClassDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"tracking" | "curriculum" | "students" | "strengths">("tracking");
  // Which curriculum the progress tab shows: main Writing/Speaking or Reading/Listening
  const [track, setTrack] = useState<"ws" | "rl">("ws");
  const [rlAssign, setRlAssign] = useState<{ lessonId?: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Filters
  const [skillFilter, setSkillFilter] = useState<string>("all");
  const [assignmentFilter, setAssignmentFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Lesson expand & edit state
  const [expandedLessonId, setExpandedLessonId] = useState<string | null>(null);
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [lessonStatus, setLessonStatus] = useState<LessonStatus>("not_taught");
  const [lessonDate, setLessonDate] = useState("");
  const [lessonPrivateNote, setLessonPrivateNote] = useState("");
  const [lessonReviewNote, setLessonReviewNote] = useState("");
  const [lessonReviewTargetId, setLessonReviewTargetId] = useState("");
  const [lessonNeedsScheduling, setLessonNeedsScheduling] = useState(false);
  const [savingLesson, setSavingLesson] = useState(false);

  // Create Assignment Modal
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [asgTitle, setAsgTitle] = useState("");
  const [asgPrompt, setAsgPrompt] = useState("");
  const [asgSkill, setAsgSkill] = useState<"speaking" | "writing">("speaking");
  const [asgPart, setAsgPart] = useState("Part 2");
  const [asgDueDate, setAsgDueDate] = useState("");
  const [asgLessonId, setAsgLessonId] = useState<string>("");
  const [asgStudentId, setAsgStudentId] = useState<string>(""); // empty = whole class
  const [savingAsg, setSavingAsg] = useState(false);

  // Add Student Modal
  const [showStudentModal, setShowStudentModal] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [stuName, setStuName] = useState("");
  const [stuEmail, setStuEmail] = useState("");
  const [stuTargetBand, setStuTargetBand] = useState("");
  const [savingStudent, setSavingStudent] = useState(false);
  const [studentMessage, setStudentMessage] = useState("");
  const [newAccount, setNewAccount] = useState<{ name: string; email: string; password: string } | null>(null);

  const fetchData = useCallback(async () => {
    const res = await fetch(`/api/classes/${classId}`, { cache: "no-store" });
    if (!res.ok) return null;
    const json = (await res.json()) as ClassDetailResponse;
    setData(json);
    return json;
  }, [classId]);
  const loadData = useCallback(async () => {
    await fetchData();
    setLoading(false);
  }, [fetchData]);

  useEffect(() => {
    (async () => {
      const json = await fetchData();
      setLoading(false);
      // Reading/Listening scores live on IELTS DAT English: pull them (server throttles to once a minute)
      const open = json?.trackingRows.some((r) => isIeltsTask(r) && r.status !== "completed");
      if (json?.classInfo.ielts_class_code && open) {
        const r = await fetch(`/api/classes/${classId}/ielts/sync`, { method: "POST" }).catch(() => null);
        const out = await r?.json().catch(() => null);
        if (out?.changed) await loadData();
      }
    })();
    if (new URLSearchParams(window.location.search).get("tab") === "manh-yeu") setActiveTab("strengths");
    if (new URLSearchParams(window.location.search).get("tab") === "rl") {
      setActiveTab("curriculum");
      setTrack("rl");
    }
  }, [fetchData, loadData, classId]);

  function openLessonEditor(lesson: ClassLesson) {
    setActiveTab("curriculum");
    setExpandedLessonId(lesson.id);
    setEditingLessonId(lesson.id);
    setLessonStatus(lesson.status);
    setLessonDate(
      lesson.taught_date ||
        (lesson.status === "not_taught" ? vnDay() : "")
    );
    setLessonPrivateNote(lesson.teacher_private_note || "");
    setLessonReviewNote(lesson.review_needed_note || "");
    setLessonReviewTargetId(lesson.review_target_lesson_id || "");
    setLessonNeedsScheduling(Boolean(lesson.review_needs_scheduling));
  }

  function formatCleanLessonTitle(title: string): string {
    return title.replace(/^(buổi|lesson)\s*\d+\s*[:.\-–—]\s*/i, "").trim() || title;
  }

  const activeLessons = useMemo(
    () => (data ? (track === "rl" ? data.rlLessons || [] : data.lessons) : []),
    [data, track]
  );
  const lessonWeeks = useMemo(() => {
    if (!data) return [];
    const perWeek = track === "rl" ? Math.max(1, data.classInfo.rl_lessons_per_week || 2) : 2;
    const groups: Array<{ weekNumber: number; lessons: ClassLesson[] }> = [];
    activeLessons.forEach((lesson, idx) => {
      const weekIdx = Math.floor(idx / perWeek);
      if (!groups[weekIdx]) {
        groups[weekIdx] = { weekNumber: weekIdx + 1, lessons: [] };
      }
      groups[weekIdx].lessons.push(lesson);
    });
    return groups;
  }, [data, activeLessons, track]);

  async function handleSaveLesson(e: React.FormEvent) {
    e.preventDefault();
    if (!editingLessonId) return;
    setSavingLesson(true);
    const res = await fetch(
      `/api/classes/${classId}/lessons/${editingLessonId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: lessonStatus,
          taughtDate: lessonStatus === "not_taught" ? null : lessonDate || null,
          teacherPrivateNote: lessonPrivateNote,
          reviewNeededNote: lessonReviewNote,
          reviewTargetLessonId: lessonNeedsScheduling
            ? null
            : lessonReviewTargetId || null,
          reviewNeedsScheduling: lessonNeedsScheduling,
        }),
      }
    );
    setSavingLesson(false);
    if (res.ok) {
      setEditingLessonId(null);
      await loadData();
    }
  }

  function openAssignFromLesson(lesson?: ClassLesson) {
    if (lesson) {
      setAsgLessonId(lesson.id);
      const skill: "speaking" | "writing" =
        lesson.skill === "writing" ? "writing" : "speaking";
      setAsgSkill(skill);
      setAsgPart(skill === "speaking" ? "Part 2" : "Task 2");
      setAsgTitle(`Bài tập · ${lesson.title}`);
      setAsgPrompt(lesson.homework_suggestion || lesson.objectives || "");
    } else {
      setAsgLessonId("");
      setAsgTitle("");
      setAsgPrompt("");
    }
    setAsgStudentId("");
    setShowAssignModal(true);
  }

  async function handleCreateAssignment(e: React.FormEvent) {
    e.preventDefault();
    setSavingAsg(true);
    const res = await fetch(`/api/classes/${classId}/assignments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: asgTitle,
        prompt: asgPrompt,
        skill: asgSkill,
        partOrTask: asgPart,
        dueDate: asgDueDate || null,
        classLessonId: asgLessonId || null,
        studentId: asgStudentId || null,
      }),
    });
    setSavingAsg(false);
    if (res.ok) {
      setShowAssignModal(false);
      setActiveTab("tracking");
      await loadData();
    }
  }

  async function handleAddStudent(e: React.FormEvent) {
    e.preventDefault();
    setSavingStudent(true);
    setStudentMessage("");
    const res = await fetch(`/api/classes/${classId}/students`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: stuName,
        email: stuEmail,
        targetBand: stuTargetBand || undefined,
      }),
    });
    const json = await res.json();
    setSavingStudent(false);
    if (!res.ok) {
      setStudentMessage(json.error || "Không thể thêm học sinh.");
      return;
    }
    if (json.createdNewAccount && json.defaultPasswordNote) {
      setNewAccount({
        name: stuName.trim(),
        email: stuEmail.trim().toLowerCase(),
        password: json.defaultPasswordNote,
      });
    } else {
      setShowStudentModal(false);
    }
    setStuName("");
    setStuEmail("");
    setStuTargetBand("");
    await loadData();
  }

  const filteredTracking = useMemo(() => {
    if (!data) return [];
    return data.trackingRows.filter((row) => {
      if (skillFilter !== "all" && row.skill !== skillFilter) return false;
      if (assignmentFilter !== "all" && row.assignment_id !== assignmentFilter)
        return false;
      if (statusFilter !== "all" && row.status !== statusFilter) return false;
      return true;
    });
  }, [data, skillFilter, assignmentFilter, statusFilter]);

  const selectedAssignment = data?.assignments.find((a) => a.id === assignmentFilter);
  const selectedRows =
    data?.trackingRows.filter((r) => r.assignment_id === assignmentFilter) ?? [];

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-32 rounded-3xl bg-white/70 animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-36 rounded-3xl bg-white/70 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="card-soft p-8 text-center">
        <p className="font-bold text-[#163242]">Không tìm thấy lớp học này.</p>
        <Link
          href="/teacher/classes"
          className="mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-[#22b5ab]"
        >
          <ArrowLeft className="h-4 w-4" /> Quay lại danh sách lớp
        </Link>
      </div>
    );
  }

  const { classInfo } = data;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="hero-aqua-gradient rounded-3xl p-6 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/teacher/classes"
            className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-bold text-white hover:bg-white/30 transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Tất cả lớp học
          </Link>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(classInfo.invite_code);
              setCopiedCode(true);
              setTimeout(() => setCopiedCode(false), 1800);
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3.5 py-1 text-xs font-extrabold text-[#163242] shadow-sm cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5 text-[#ff9f38]" />
            Mã mời lớp: {classInfo.invite_code}
            {copiedCode && <span className="text-emerald-600">(Đã chép)</span>}
          </button>
        </div>

        <div className="mt-4 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                {classInfo.name}
              </h1>
              {classInfo.target_band && (
                <span className="rounded-full bg-[#ff9f38] px-3 py-0.5 text-xs font-extrabold text-white shadow-sm">
                  Band mục tiêu {classInfo.target_band}
                </span>
              )}
            </div>
            <p className="mt-1.5 text-sm font-medium text-white/90 flex flex-wrap items-center gap-3">
              {classInfo.schedule_label && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-4 w-4" />
                  {classInfo.schedule_label}
                </span>
              )}
              {classInfo.curriculum_name && (
                <span className="inline-flex items-center gap-1">
                  <BookOpen className="h-4 w-4" />
                  {classInfo.curriculum_name}
                </span>
              )}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <button
              type="button"
              onClick={() => setShowStudentModal(true)}
              className="inline-flex min-h-11 sm:min-h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-white/95 px-3 sm:px-4 py-2 text-xs font-extrabold text-[#163242] shadow-sm hover:bg-white cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5 text-[#2ec4b6]" />
              Thêm học sinh
            </button>
            <button
              type="button"
              onClick={() => setShowBulkModal(true)}
              className="inline-flex min-h-11 sm:min-h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-white/95 px-3 sm:px-4 py-2 text-xs font-extrabold text-[#163242] shadow-sm hover:bg-white cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5 text-[#256fe5]" />
              Thêm nhiều em
            </button>
            <Link
              href={`/teacher/classes/${classId}/assignments/new`}
              className="btn-tangerine col-span-2 inline-flex items-center justify-center gap-1.5 rounded-full px-5 py-2 text-xs font-extrabold"
            >
              <Plus className="h-4 w-4" />
              Giao bài tập mới
            </Link>
          </div>
        </div>
      </div>

      {/* 4 Priority Overview Cards: Answers "Lớp đang học đến đâu & cần ôn gì?" + "Bài cần xử lý" */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* 1. Buổi vừa dạy */}
        <div className="card-soft p-5 flex flex-col justify-between gap-3">
          <div>
            <p className="text-[12px] font-extrabold uppercase tracking-wider text-[#22a69c]">
              Buổi vừa dạy
            </p>
            {data.lastTaughtLesson ? (
              <div className="mt-2 space-y-1.5">
                <p className="text-sm font-extrabold text-[#163242] leading-snug">
                  {data.lastTaughtLesson.title}
                </p>
                <div className="flex items-center gap-2">
                  <LessonStatusBadge status={data.lastTaughtLesson.status} />
                  {data.lastTaughtLesson.taught_date && (
                    <span className="text-xs text-[#5c7b8c]">
                      {data.lastTaughtLesson.taught_date}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <p className="mt-2 text-sm text-[#6b8796]">
                Chưa ghi nhận buổi dạy nào.
              </p>
            )}
          </div>
          {data.lastTaughtLesson && (
            <button
              type="button"
              onClick={() => openLessonEditor(data.lastTaughtLesson!)}
              className="inline-flex items-center gap-1 text-xs font-extrabold text-[#0f766e] hover:underline cursor-pointer"
            >
              Mở ghi nhận buổi này <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* 2. Buổi tiếp theo */}
        <div className="card-soft p-5 flex flex-col justify-between gap-3">
          <div>
            <p className="text-[12px] font-extrabold uppercase tracking-wider text-[#0284c7]">
              Buổi tiếp theo
            </p>
            {data.nextLesson ? (
              <div className="mt-2 space-y-1.5">
                <p className="text-sm font-extrabold text-[#163242] leading-snug">
                  {data.nextLesson.title}
                </p>
                <p className="text-xs text-[#527182] line-clamp-2">
                  {data.nextLesson.objectives}
                </p>
              </div>
            ) : (
              <p className="mt-2 text-sm font-semibold text-emerald-700 flex items-center gap-1">
                <CheckCircle2 className="h-4 w-4" /> Đã xong toàn bộ lộ trình
              </p>
            )}
          </div>
          {data.nextLesson && (
            <button
              type="button"
              onClick={() => openLessonEditor(data.nextLesson!)}
              className="inline-flex items-center gap-1 text-xs font-extrabold text-[#0284c7] hover:underline cursor-pointer"
            >
              Cập nhật tiến độ buổi này <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* 3. Nội dung cần ôn lại */}
        <div className="card-soft p-5 border-amber-200/90 bg-amber-50/35 flex flex-col justify-between gap-3">
          <div>
            <p className="text-[12px] font-extrabold uppercase tracking-wider text-amber-700 flex items-center gap-1">
              <AlertTriangle className="h-3.5 w-3.5" />
              Nội dung cần ôn lại ({data.reviewItems.length})
            </p>
            {data.reviewItems.length === 0 ? (
              <p className="mt-2 text-xs text-[#5c7b8c]">
                Hiện chưa có nội dung nào bị dời hoặc cần ôn lại.
              </p>
            ) : (
              <ul className="mt-2 space-y-2">
                {data.reviewItems.slice(0, 2).map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => openLessonEditor(item)}
                      className="w-full text-left rounded-xl bg-white border border-amber-200 p-2 hover:border-amber-400 transition cursor-pointer"
                    >
                      <p className="text-xs font-bold text-[#163242] line-clamp-2">
                        {item.review_needed_note || item.title}
                      </p>
                      <p className="mt-1 text-[12px] font-bold text-amber-700">
                        {item.review_needs_scheduling
                          ? "• Cần xếp lịch ôn"
                          : item.review_target_lesson_title
                          ? `• Ôn ở: ${item.review_target_lesson_title}`
                          : `• Từ: ${item.title}`}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {data.reviewItems.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveTab("curriculum")}
              className="inline-flex items-center gap-1 text-xs font-extrabold text-amber-800 hover:underline cursor-pointer"
            >
              Xem cả giáo trình <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* 4. Bài cần giáo viên xử lý */}
        <div className="card-soft p-5 border-orange-200/90 bg-orange-50/35 flex flex-col justify-between gap-3">
          <div>
            <p className="text-[12px] font-extrabold uppercase tracking-wider text-orange-700 flex items-center gap-1">
              <Sparkles className="h-3.5 w-3.5" />
              Bài cần giáo viên xử lý ({data.actionItems.length})
            </p>
            {data.actionItems.length === 0 ? (
              <p className="mt-2 text-xs text-emerald-700 font-semibold">
                Tuyệt vời! Không còn bài nào chờ chấm.
              </p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {data.actionItems.slice(0, 3).map((item) => (
                  <li key={item.student_assignment_id}>
                    <Link
                      href={`/teacher/grading/${item.student_assignment_id}`}
                      className="flex items-center justify-between gap-2 rounded-xl bg-white border border-orange-200/80 px-2.5 py-1.5 hover:border-[#ff9f38] transition"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[#163242]">
                          {item.student_name}
                        </p>
                        <p className="truncate text-[12px] text-[#5c7b8c]">
                          {item.skill === "speaking" ? "Speaking" : "Writing"} ·{" "}
                          {item.part_or_task}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[12px] font-extrabold ${
                          item.status === "pending_recheck"
                            ? "bg-teal-100 text-teal-800"
                            : "bg-orange-100 text-orange-800"
                        }`}
                      >
                        {item.status === "pending_recheck"
                          ? "Kiểm tra lại"
                          : "Chấm ngay"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {data.actionItems.length > 0 && (
            <Link
              href={`/teacher/grading/${data.actionItems[0].student_assignment_id}`}
              className="inline-flex items-center gap-1 text-xs font-extrabold text-orange-700 hover:underline"
            >
              Bắt đầu chấm liên tục <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>

      {/* Main Workspace Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#d4ecec] pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("tracking")}
          className={`inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-extrabold transition cursor-pointer ${
            activeTab === "tracking"
              ? "bg-[#163242] text-white shadow-sm"
              : "bg-white text-[#4c6b7c] border border-[#d4ecec] hover:border-[#2ec4b6]"
          }`}
        >
          <ClipboardList className="h-4 w-4" />
          Theo dõi bài tập ({data.trackingRows.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("curriculum")}
          className={`inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-extrabold transition cursor-pointer ${
            activeTab === "curriculum"
              ? "bg-[#163242] text-white shadow-sm"
              : "bg-white text-[#4c6b7c] border border-[#d4ecec] hover:border-[#2ec4b6]"
          }`}
        >
          <BookOpen className="h-4 w-4" />
          Tiến độ giáo trình ({data.lessons.length} buổi)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("students")}
          className={`inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-extrabold transition cursor-pointer ${
            activeTab === "students"
              ? "bg-[#163242] text-white shadow-sm"
              : "bg-white text-[#4c6b7c] border border-[#d4ecec] hover:border-[#2ec4b6]"
          }`}
        >
          <Users className="h-4 w-4" />
          Học sinh ({data.students.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("strengths")}
          className={`inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-extrabold transition cursor-pointer ${
            activeTab === "strengths"
              ? "bg-[#163242] text-white shadow-sm"
              : "bg-white text-[#4c6b7c] border border-[#d4ecec] hover:border-[#2ec4b6]"
          }`}
        >
          <BarChart3 className="h-4 w-4" />
          Mạnh/yếu
        </button>
      </div>

      {/* TAB 1: Assignment Tracking Table */}
      {activeTab === "tracking" && (
        <div className="card-soft p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#527182]">
                <Filter className="h-3.5 w-3.5" /> Lọc:
              </span>
              <select
                value={skillFilter}
                onChange={(e) => setSkillFilter(e.target.value)}
                className="pill-input px-3 py-2.5 sm:py-1.5 text-sm sm:text-xs font-semibold bg-white"
              >
                <option value="all">Tất cả kỹ năng</option>
                <option value="speaking">Speaking</option>
                <option value="writing">Writing</option>
                <option value="reading">Reading</option>
                <option value="listening">Listening</option>
              </select>

              <select
                value={assignmentFilter}
                onChange={(e) => setAssignmentFilter(e.target.value)}
                className="pill-input px-3 py-2.5 sm:py-1.5 text-sm sm:text-xs font-semibold bg-white max-w-[240px]"
              >
                <option value="all">Tất cả đợt bài tập</option>
                {data.assignments.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="pill-input px-3 py-2.5 sm:py-1.5 text-sm sm:text-xs font-semibold bg-white"
              >
                <option value="all">Tất cả trạng thái</option>
                <option value="not_submitted">Chưa nộp</option>
                <option value="pending_feedback">Chờ feedback</option>
                <option value="revision_requested">Chờ nộp bài sửa</option>
                <option value="pending_recheck">Chờ kiểm tra lại</option>
                <option value="completed">Hoàn tất</option>
              </select>
            </div>

            <Link
              href={`/teacher/classes/${classId}/assignments/new`}
              className="btn-tangerine inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold"
            >
              <Plus className="h-3.5 w-3.5" /> Giao đợt bài tập
            </Link>
          </div>

          {selectedAssignment && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d8eeee] bg-[#f7fcfc] px-4 py-3">
              <p className="min-w-0 text-sm text-[#527182]">
                Đang xem bài{" "}
                <strong className="text-[#163242]">{selectedAssignment.title}</strong>
              </p>
              <div className="flex items-start gap-2">
                <EditAssignmentButton
                  key={selectedAssignment.id}
                  assignmentId={selectedAssignment.id}
                  title={selectedAssignment.title}
                  onSaved={loadData}
                />
                <DeleteAssignmentButton
                  assignmentId={selectedAssignment.id}
                  title={selectedAssignment.title}
                  assignedCount={selectedRows.length}
                  workCount={selectedRows.filter((r) => r.status !== "not_submitted").length}
                  onDeleted={async () => {
                    setAssignmentFilter("all");
                    await loadData();
                  }}
                />
              </div>
            </div>
          )}

          {/* Phone: one card per row so the grading button is always in reach */}
          <ul className="sm:hidden divide-y divide-[#eef7f7]">
            {filteredTracking.length === 0 ? (
              <li className="py-8 text-center text-sm text-[#6b8796]">
                Không có bài tập nào khớp bộ lọc hiện tại.
              </li>
            ) : (
              filteredTracking.map((row) => {
                const action = gradingAction(row.status);
                return (
                  <li key={row.student_assignment_id} className="py-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <Link
                        href={`/teacher/classes/${classId}/students/${row.student_id}`}
                        className="inline-flex min-w-0 items-center gap-2.5"
                      >
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-extrabold text-white"
                          style={{ backgroundColor: row.student_avatar_color }}
                        >
                          {row.student_name.slice(0, 1).toUpperCase()}
                        </span>
                        <span className="text-[15px] font-bold leading-snug text-[#163242]">
                          {row.student_name}
                        </span>
                      </Link>
                      <div className="shrink-0 pt-1.5">
                        <AssignmentStatusBadge status={row.status} />
                      </div>
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[#163242] leading-snug">
                        {row.assignment_title}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-semibold text-[#527182]">
                        <SkillBadge skill={row.skill} partOrTask={row.part_or_task} />
                        {row.due_date && <span>Hạn nộp: {row.due_date}</span>}
                        <span>
                          {isIeltsTask(row)
                            ? scoreText(row) || "Chưa làm"
                            : scoreText(row)
                            ? `${scoreText(row)} câu đúng`
                            : row.version_count > 0
                            ? `${row.version_count} bản nộp`
                            : "Chưa có file"}
                        </span>
                        {row.latest_feedback_status === "draft" && (
                          <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[12px] font-bold text-slate-700">
                            Có nháp
                          </span>
                        )}
                      </div>
                    </div>
                    {isIeltsTask(row) ? null : (
                    <Link
                      href={`/teacher/grading/${row.student_assignment_id}`}
                      className={`flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full px-4 text-sm font-extrabold transition ${
                        action.primary
                          ? "btn-tangerine"
                          : "border border-[#cde6e8] bg-white text-[#163242] hover:border-[#2ec4b6]"
                      }`}
                    >
                      {action.label}
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                    )}
                  </li>
                );
              })
            )}
          </ul>

          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#e0f0f0] text-[12px] font-extrabold uppercase tracking-wider text-[#5c7b8c]">
                  <th className="py-3 pr-4">Học sinh</th>
                  <th className="py-3 pr-4">Đợt bài tập</th>
                  <th className="py-3 pr-4">Kỹ năng</th>
                  <th className="py-3 pr-4">Phiên bản</th>
                  <th className="py-3 pr-4">Trạng thái</th>
                  <th className="py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef7f7] text-sm">
                {filteredTracking.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-8 text-center text-sm text-[#6b8796]"
                    >
                      Không có bài tập nào khớp bộ lọc hiện tại.
                    </td>
                  </tr>
                ) : (
                  filteredTracking.map((row) => (
                    <tr
                      key={row.student_assignment_id}
                      className="hover:bg-[#f6fcfc] transition"
                    >
                      <td className="py-3.5 pr-4">
                        <Link
                          href={`/teacher/classes/${classId}/students/${row.student_id}`}
                          className="inline-flex items-center gap-2.5 group"
                        >
                          <span
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white"
                            style={{ backgroundColor: row.student_avatar_color }}
                          >
                            {row.student_name.slice(0, 1).toUpperCase()}
                          </span>
                          <span className="font-bold text-[#163242] group-hover:text-[#0f766e] group-hover:underline">
                            {row.student_name}
                          </span>
                        </Link>
                      </td>
                      <td className="py-3.5 pr-4">
                        <p className="font-semibold text-[#163242] line-clamp-1">
                          {row.assignment_title}
                        </p>
                        {row.due_date && (
                          <p className="text-[12px] text-[#6b8796]">
                            Hạn nộp: {row.due_date}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 pr-4">
                        <SkillBadge
                          skill={row.skill}
                          partOrTask={row.part_or_task}
                        />
                      </td>
                      <td className="py-3.5 pr-4 text-xs font-semibold text-[#527182]">
                        {isIeltsTask(row)
                          ? scoreText(row) || "Chưa làm"
                          : scoreText(row)
                          ? `${scoreText(row)} câu đúng`
                          : row.version_count > 0
                          ? `${row.version_count} bản nộp`
                          : "Chưa có file"}
                        {row.latest_feedback_status === "draft" && (
                          <span className="ml-1.5 rounded bg-slate-200 px-1.5 py-0.5 text-[12px] font-bold text-slate-700">
                            Có nháp
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 pr-4">
                        <AssignmentStatusBadge status={row.status} />
                      </td>
                      <td className="py-3.5 text-right">
                        {isIeltsTask(row) ? (
                          <span className="text-xs font-semibold text-[#6b8796]">Tự chấm</span>
                        ) : (
                        <Link
                          href={`/teacher/grading/${row.student_assignment_id}`}
                          className={`inline-flex min-h-9 items-center gap-1 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
                            gradingAction(row.status).primary
                              ? "btn-tangerine"
                              : "border border-[#cde6e8] bg-white text-[#163242] hover:border-[#2ec4b6]"
                          }`}
                        >
                          {gradingAction(row.status).label}
                        </Link>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: Class-specific Curriculum Progress — Compact Week-grouped (2 lessons/week) */}
      {activeTab === "curriculum" && (
        <div className="space-y-4">
          <div role="tablist" aria-label="Giáo trình" className="inline-flex rounded-full border border-[#d4ecec] bg-white p-1">
            {([
              ["ws", `Writing / Speaking (${data.lessons.length})`],
              ["rl", `Reading / Listening (${(data.rlLessons || []).length})`],
            ] as const).map(([k, text]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={track === k}
                onClick={() => {
                  setTrack(k);
                  setExpandedLessonId(null);
                  setEditingLessonId(null);
                }}
                className={`min-h-9 rounded-full px-4 text-sm font-extrabold transition cursor-pointer ${
                  track === k ? "bg-[#163242] text-white" : "text-[#4c6b7c] hover:text-[#163242]"
                }`}
              >
                {text}
              </button>
            ))}
          </div>
          {track === "rl" && (
            <RlTrackPanel
              classId={classId}
              rlCurriculumId={data.classInfo.rl_curriculum_id}
              rlCurriculumName={data.classInfo.rl_curriculum_name}
              rlLessons={data.rlLessons || []}
              onChanged={async () => {
                await loadData();
              }}
              onAssign={() => setRlAssign({})}
            />
          )}
          {activeLessons.length > 0 && (
            <BulkTaughtBar key={track} classId={classId} weeks={lessonWeeks} onChanged={loadData} track={track} />
          )}
          {activeLessons.length === 0 ? (
            track === "ws" ? (
              <div className="card-soft p-8 text-center text-sm text-[#527182]">
                Lớp này chưa được gắn giáo trình.
              </div>
            ) : null
          ) : (
            lessonWeeks.map((week) => {
              const taughtInWeek = week.lessons.filter(
                (l) => l.status === "taught"
              ).length;
              return (
                <div
                  key={week.weekNumber}
                  className="card-soft overflow-hidden"
                >
                  {/* Week Header */}
                  <div className="flex items-center justify-between bg-[#f2fbfb] border-b border-[#d8eeee] px-5 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-[#163242] px-3 py-0.5 text-xs font-extrabold tracking-wide text-white">
                        Tuần {week.weekNumber}
                      </span>
                      <span className="text-xs font-semibold text-[#527182]">
                        {week.lessons.length} lessons
                      </span>
                    </div>
                    <span className="text-xs font-bold text-[#0f766e]">
                      {taughtInWeek}/{week.lessons.length} đã dạy
                    </span>
                  </div>

                  {/* Compact Lesson Rows */}
                  <div className="divide-y divide-[#ebf6f6]">
                    {week.lessons.map((lesson) => {
                      const isExpanded = expandedLessonId === lesson.id;
                      const isEditing = editingLessonId === lesson.id;
                      const hasReview =
                        Boolean(lesson.review_needed_note?.trim()) ||
                        Boolean(lesson.review_needs_scheduling);

                      return (
                        <div key={lesson.id} className="bg-white">
                          {/* Compact clickable header row */}
                          <button
                            type="button"
                            onClick={() => {
                              if (isExpanded) {
                                setExpandedLessonId(null);
                                if (isEditing) setEditingLessonId(null);
                              } else {
                                setExpandedLessonId(lesson.id);
                              }
                            }}
                            className={`w-full flex items-center justify-between gap-3 px-5 py-3.5 text-left transition cursor-pointer ${
                              isExpanded
                                ? "bg-[#f7fcfc]"
                                : "hover:bg-[#f9fdfd]"
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="shrink-0 rounded-xl bg-[#e6f7f6] border border-[#bde8e5] px-2.5 py-1 text-[12px] font-extrabold tracking-wide text-[#0f766e]">
                                Buổi {lesson.order_index}
                              </span>
                              <span className="truncate text-sm font-bold text-[#163242]">
                                {formatCleanLessonTitle(lesson.title)}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {hasReview && (
                                <span
                                  className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[12px] font-extrabold text-amber-800"
                                  title={
                                    lesson.review_needed_note || "Cần ôn lại"
                                  }
                                >
                                  <AlertTriangle className="h-3 w-3" />
                                  <span className="hidden sm:inline">Cần ôn</span>
                                </span>
                              )}
                              <LessonStatusBadge status={lesson.status} />
                              <span className="text-[#5c7b8c]">
                                {isExpanded ? (
                                  <ChevronUp className="h-4 w-4" />
                                ) : (
                                  <ChevronDown className="h-4 w-4" />
                                )}
                              </span>
                            </div>
                          </button>

                          {/* Expanded Lesson Detail Panel */}
                          {isExpanded && (
                            <div className="border-t border-[#e5f3f3] bg-[#fafefe] px-5 py-4 space-y-4">
                              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                                <div className="space-y-2 flex-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <SkillBadge skill={lesson.skill} />
                                    {lesson.taught_date && (
                                      <span className="text-xs font-semibold text-[#5c7b8c]">
                                        Ngày dạy thực tế: {lesson.taught_date}
                                      </span>
                                    )}
                                  </div>

                                  {lesson.objectives && (
                                    <p className="text-xs text-[#355464] leading-relaxed">
                                      <strong>Mục tiêu:</strong>{" "}
                                      {lesson.objectives}
                                    </p>
                                  )}
                                  {lesson.homework_suggestion && (
                                    <p className="text-xs text-[#527182] leading-relaxed">
                                      <strong>Bài tập gợi ý:</strong>{" "}
                                      {lesson.homework_suggestion}
                                    </p>
                                  )}
                                  {lesson.materials_url && (
                                    <a
                                      href={lesson.materials_url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center gap-1 text-xs font-bold text-[#0f766e] hover:underline"
                                    >
                                      <ExternalLink className="h-3.5 w-3.5" />
                                      {lesson.materials_label ||
                                        "Tài liệu buổi học"}
                                    </a>
                                  )}

                                  {lesson.review_needed_note && (
                                    <div className="rounded-2xl bg-amber-50 border border-amber-200 px-3.5 py-2 text-xs text-amber-900">
                                      <strong>Cần ôn lại:</strong>{" "}
                                      {lesson.review_needed_note}{" "}
                                      <span className="ml-1 inline-block rounded-full bg-amber-200/70 px-2 py-0.5 text-[12px] font-extrabold">
                                        {lesson.review_needs_scheduling
                                          ? "Cần xếp lịch"
                                          : lesson.review_target_lesson_title
                                          ? `Ôn ở: ${lesson.review_target_lesson_title}`
                                          : "Đã ghi nhận"}
                                      </span>
                                    </div>
                                  )}

                                  {lesson.teacher_private_note && (
                                    <div className="rounded-2xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-xs text-slate-700">
                                      <strong>Ghi chú riêng GV:</strong>{" "}
                                      {lesson.teacher_private_note}
                                    </div>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                  {track === "rl" && data.classInfo.ielts_class_code ? (
                                    // Linked: choose a test on IELTS DAT English (or switch to Google Docs there)
                                    <button
                                      type="button"
                                      onClick={() => setRlAssign({ lessonId: lesson.id })}
                                      className="rounded-full border border-[#cde6e8] bg-white px-3.5 py-1.5 text-xs font-extrabold text-[#163242] hover:border-[#ff9f38] cursor-pointer"
                                    >
                                      + Giao bài từ buổi này
                                    </button>
                                  ) : (
                                    <Link
                                      href={`/teacher/classes/${classId}/assignments/new?lessonId=${lesson.id}`}
                                      className="rounded-full border border-[#cde6e8] bg-white px-3.5 py-1.5 text-xs font-extrabold text-[#163242] hover:border-[#ff9f38]"
                                    >
                                      + Giao bài từ buổi này
                                    </Link>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      isEditing
                                        ? setEditingLessonId(null)
                                        : openLessonEditor(lesson)
                                    }
                                    className="btn-mint rounded-full px-4 py-1.5 text-xs font-extrabold cursor-pointer"
                                  >
                                    {isEditing
                                      ? "Đóng chỉnh sửa"
                                      : "Ghi nhận buổi dạy"}
                                  </button>
                                </div>
                              </div>

                              {/* Inline Lesson Progress Editor */}
                              {isEditing && (
                                <form
                                  onSubmit={handleSaveLesson}
                                  className="pt-4 border-t border-[#d8eeee] grid grid-cols-1 md:grid-cols-2 gap-4"
                                >
                                  <div>
                                    <label className="block text-xs font-bold text-[#355464] mb-1">
                                      Trạng thái buổi học
                                    </label>
                                    <select
                                      value={lessonStatus}
                                      onChange={(e) =>
                                        setLessonStatus(
                                          e.target.value as LessonStatus
                                        )
                                      }
                                      className="pill-input w-full px-3 py-2 text-sm bg-white"
                                    >
                                      <option value="not_taught">Chưa dạy</option>
                                      <option value="partially_taught">
                                        Dạy một phần
                                      </option>
                                      <option value="taught">Đã dạy</option>
                                    </select>
                                  </div>

                                  <div>
                                    <label className="block text-xs font-bold text-[#355464] mb-1">
                                      Ngày dạy thực tế
                                    </label>
                                    <input
                                      type="date"
                                      value={lessonDate}
                                      onChange={(e) =>
                                        setLessonDate(e.target.value)
                                      }
                                      className="pill-input w-full px-3 py-2 text-sm"
                                    />
                                  </div>

                                  <div className="md:col-span-2">
                                    <label className="block text-xs font-bold text-[#355464] mb-1">
                                      Nội dung cần ôn lại / dời sang buổi khác (sẽ
                                      hiện trên tổng quan lớp)
                                    </label>
                                    <textarea
                                      rows={2}
                                      value={lessonReviewNote}
                                      onChange={(e) =>
                                        setLessonReviewNote(e.target.value)
                                      }
                                      placeholder="VD: Chưa kịp luyện phần kể kỷ niệm 30–45s cho Speaking Part 2..."
                                      className="pill-input w-full px-3.5 py-2 text-sm"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-xs font-bold text-[#355464] mb-1">
                                      Chọn buổi sẽ ôn lại nội dung này
                                    </label>
                                    <select
                                      disabled={lessonNeedsScheduling}
                                      value={lessonReviewTargetId}
                                      onChange={(e) =>
                                        setLessonReviewTargetId(e.target.value)
                                      }
                                      className="pill-input w-full px-3 py-2 text-sm bg-white disabled:opacity-50"
                                    >
                                      <option value="">
                                        -- Chưa chọn buổi cụ thể --
                                      </option>
                                      {activeLessons
                                        .filter((l) => l.id !== lesson.id)
                                        .map((l) => (
                                          <option key={l.id} value={l.id}>
                                            Buổi {l.order_index}:{" "}
                                            {formatCleanLessonTitle(l.title)}
                                          </option>
                                        ))}
                                    </select>
                                  </div>

                                  <div className="flex items-center pt-5">
                                    <label className="inline-flex items-center gap-2 text-sm font-bold text-amber-800 cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={lessonNeedsScheduling}
                                        onChange={(e) =>
                                          setLessonNeedsScheduling(
                                            e.target.checked
                                          )
                                        }
                                        className="h-4 w-4 accent-[#ff9f38]"
                                      />
                                      Đánh dấu “Cần xếp lịch”
                                    </label>
                                  </div>

                                  <div className="md:col-span-2">
                                    <label className="block text-xs font-bold text-[#355464] mb-1">
                                      Ghi chú riêng của giáo viên (chỉ giáo viên
                                      thấy)
                                    </label>
                                    <textarea
                                      rows={2}
                                      value={lessonPrivateNote}
                                      onChange={(e) =>
                                        setLessonPrivateNote(e.target.value)
                                      }
                                      placeholder="Ghi chú tiến độ thực tế, học sinh nào cần chú ý..."
                                      className="pill-input w-full px-3.5 py-2 text-sm"
                                    />
                                  </div>

                                  <div className="md:col-span-2 flex justify-end gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setEditingLessonId(null)}
                                      className="rounded-full border border-[#cde6e8] px-4 py-2 text-xs font-bold text-[#527182] cursor-pointer"
                                    >
                                      Hủy
                                    </button>
                                    <button
                                      type="submit"
                                      disabled={savingLesson}
                                      className="btn-tangerine rounded-full px-5 py-2 text-xs font-extrabold cursor-pointer"
                                    >
                                      {savingLesson
                                        ? "Đang lưu..."
                                        : "Lưu tiến độ buổi học"}
                                    </button>
                                  </div>
                                </form>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {activeTab === "strengths" && (
        <StrengthsTab classId={classId} onAssignRl={() => setRlAssign({})} />
      )}

      {/* TAB 3: Students Roster */}
      {activeTab === "students" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.students.map((s) => (
            <div
              key={s.id}
              className="card-soft p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                <span
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-base font-extrabold text-white"
                  style={{ backgroundColor: s.avatar_color }}
                >
                  {s.name.slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <h3 className="font-extrabold text-[#163242] truncate">
                    {s.name}
                  </h3>
                  <p className="text-xs text-[#5c7b8c] truncate">{s.email}</p>
                  {s.target_band && (
                    <span className="mt-1 inline-block rounded-full bg-[#fff3e4] px-2 py-0.5 text-[12px] font-bold text-[#c25e00]">
                      Mục tiêu {s.target_band}
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl bg-orange-50 px-3 py-2">
                  <p className="text-[12px] text-orange-700 font-semibold">
                    Chờ chấm / KT lại
                  </p>
                  <p className="text-base font-extrabold text-orange-800">
                    {s.pending_feedback_count + s.pending_recheck_count}
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-50 px-3 py-2">
                  <p className="text-[12px] text-emerald-700 font-semibold">
                    Hoàn tất
                  </p>
                  <p className="text-base font-extrabold text-emerald-800">
                    {s.completed_count}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#e8f5f5]">
                <Link
                  href={`/teacher/classes/${classId}/assignments/new?studentId=${s.id}`}
                  className="text-xs font-bold text-[#527182] hover:text-[#163242]"
                >
                  + Giao bài riêng
                </Link>
                <Link
                  href={`/teacher/classes/${classId}/students/${s.id}`}
                  className="btn-mint inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-extrabold"
                >
                  Mở hồ sơ <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      <DangerZone
        title="Xóa lớp này"
        description="Xóa lớp cùng toàn bộ bài tập, bài nộp, feedback và file ghi âm của lớp. Không khôi phục được."
        buttonLabel="Xóa lớp"
        confirm={{
          title: `Xóa lớp "${classInfo.name}"?`,
          message:
            "Toàn bộ bài tập, bài nộp, feedback và file ghi âm của lớp sẽ bị xóa. Không khôi phục được.",
          confirmLabel: "Xóa lớp",
          requireText: "XOA",
        }}
        onConfirm={async () => {
          const res = await fetch(`/api/classes/${classId}`, { method: "DELETE" });
          if (res.ok) {
            window.location.href = "/teacher/classes";
            return null;
          }
          return "Không xóa được lớp. Thử lại sau.";
        }}
      />

      {/* MODAL: Create Assignment */}
      {rlAssign && (
        <RlAssignModal
          classId={classId}
          lessons={data.rlLessons || []}
          students={data.students.map((st) => ({ id: st.id, name: st.name }))}
          presetLessonId={rlAssign.lessonId}
          onClose={() => setRlAssign(null)}
          onDone={loadData}
        />
      )}

      {showAssignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#163242]/45 p-4 backdrop-blur-xs">
          <div className="card-soft w-full max-w-xl p-6 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-extrabold text-[#163242]">
                Giao bài tập Speaking / Writing
              </h2>
              <button
                type="button"
                onClick={() => setShowAssignModal(false)}
                className="rounded-full p-1.5 text-[#527182] hover:bg-[#eef9f9] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateAssignment} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#355464] mb-1">
                    Kỹ năng
                  </label>
                  <select
                    value={asgSkill}
                    onChange={(e) => {
                      const next = e.target.value as "speaking" | "writing";
                      setAsgSkill(next);
                      setAsgPart(next === "speaking" ? "Part 2" : "Task 2");
                    }}
                    className="pill-input w-full px-3 py-2 text-sm bg-white"
                  >
                    <option value="speaking">Speaking</option>
                    <option value="writing">Writing</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#355464] mb-1">
                    Part / Task
                  </label>
                  <select
                    value={asgPart}
                    onChange={(e) => setAsgPart(e.target.value)}
                    className="pill-input w-full px-3 py-2 text-sm bg-white"
                  >
                    {asgSkill === "speaking" ? (
                      <>
                        <option value="Part 1">Part 1</option>
                        <option value="Part 2">Part 2</option>
                        <option value="Part 3">Part 3</option>
                      </>
                    ) : (
                      <>
                        <option value="Task 1">Task 1</option>
                        <option value="Task 2">Task 2</option>
                      </>
                    )}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#355464] mb-1">
                  Tên đợt bài tập *
                </label>
                <input
                  type="text"
                  required
                  value={asgTitle}
                  onChange={(e) => setAsgTitle(e.target.value)}
                  placeholder="VD: Đợt 2 · Speaking Part 2: Describe a helpful person"
                  className="pill-input w-full px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#355464] mb-1">
                  Đề bài chi tiết *
                </label>
                <textarea
                  rows={4}
                  required
                  value={asgPrompt}
                  onChange={(e) => setAsgPrompt(e.target.value)}
                  placeholder="Nhập đề bài Speaking cue card hoặc đề Writing Task 1 / Task 2..."
                  className="pill-input w-full px-3.5 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#355464] mb-1">
                    Giao cho
                  </label>
                  <select
                    value={asgStudentId}
                    onChange={(e) => setAsgStudentId(e.target.value)}
                    className="pill-input w-full px-3 py-2 text-sm bg-white"
                  >
                    <option value="">Cả lớp ({data.students.length} học sinh)</option>
                    {data.students.map((s) => (
                      <option key={s.id} value={s.id}>
                        Riêng học sinh: {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#355464] mb-1">
                    Hạn nộp (không bắt buộc)
                  </label>
                  <input
                    type="date"
                    value={asgDueDate}
                    onChange={(e) => setAsgDueDate(e.target.value)}
                    className="pill-input w-full px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAssignModal(false)}
                  className="rounded-full border border-[#cde6e8] px-4 py-2 text-xs font-bold text-[#527182] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingAsg}
                  className="btn-tangerine rounded-full px-6 py-2 text-xs font-extrabold cursor-pointer"
                >
                  {savingAsg ? "Đang giao..." : "Xác nhận giao bài"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showBulkModal && classInfo && (
        <BulkStudentsModal
          classId={classId}
          className={classInfo.name}
          onClose={() => setShowBulkModal(false)}
          onDone={() => loadData()}
        />
      )}

      {/* MODAL: Add Student */}
      {showStudentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#163242]/45 p-4 backdrop-blur-xs">
          <div className="card-soft w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-extrabold text-[#163242]">
                Thêm học sinh vào lớp
              </h2>
              <button
                type="button"
                onClick={() => { setShowStudentModal(false); setNewAccount(null); }}
                className="rounded-full p-1.5 text-[#527182] hover:bg-[#eef9f9] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAddStudent} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#355464] mb-1">
                  Họ và tên *
                </label>
                <input
                  type="text"
                  required
                  value={stuName}
                  onChange={(e) => setStuName(e.target.value)}
                  placeholder="VD: Nguyễn Gia Huy"
                  className="pill-input w-full px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#355464] mb-1">
                  Email học sinh *
                </label>
                <input
                  type="email"
                  required
                  value={stuEmail}
                  onChange={(e) => setStuEmail(e.target.value)}
                  placeholder="huy@student.vn"
                  className="pill-input w-full px-3.5 py-2 text-sm"
                />
                <p className="mt-1 text-[12px] text-[#5c7b8c]">
                  Nếu chưa có tài khoản, hệ thống tự tạo và hiện mật khẩu để
                  thầy/cô gửi cho học sinh.
                </p>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#355464] mb-1">
                  Band mục tiêu riêng (tuỳ chọn)
                </label>
                <input
                  type="text"
                  value={stuTargetBand}
                  onChange={(e) => setStuTargetBand(e.target.value)}
                  placeholder="VD: 6.5"
                  className="pill-input w-full px-3.5 py-2 text-sm"
                />
              </div>
              {studentMessage && (
                <p className="text-xs font-bold text-red-600">{studentMessage}</p>
              )}
              {newAccount && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-[#163242] space-y-1">
                  <p className="font-extrabold text-emerald-700">
                    Đã tạo tài khoản cho {newAccount.name}. Gửi thông tin này cho học sinh:
                  </p>
                  <p>
                    Email: <code className="font-bold">{newAccount.email}</code>
                  </p>
                  <p>
                    Mật khẩu: <code className="font-bold select-all">{newAccount.password}</code>
                  </p>
                  <p className="text-[12px] text-[#5c7b8c]">
                    Mật khẩu chỉ hiện một lần — hãy chép lại trước khi đóng.
                  </p>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => { setShowStudentModal(false); setNewAccount(null); }}
                  className="rounded-full border border-[#cde6e8] px-4 py-2 text-xs font-bold text-[#527182] cursor-pointer"
                >
                  {newAccount ? "Đóng" : "Hủy"}
                </button>
                <button
                  type="submit"
                  disabled={savingStudent}
                  className="btn-tangerine rounded-full px-5 py-2 text-xs font-extrabold cursor-pointer"
                >
                  {savingStudent ? "Đang thêm..." : "Thêm vào lớp"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
