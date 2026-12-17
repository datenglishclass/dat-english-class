"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Calendar,
  Check,
  ClipboardList,
  Copy,
  FileText,
  Headphones,
  Link2,
  Mic,
  PenTool,
  Send,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { PART_OPTIONS } from "@/lib/types";

export type ComposerSkill = "speaking" | "writing" | "reading" | "listening";

const DEFAULT_PART: Record<ComposerSkill, string> = {
  speaking: "Part 2",
  writing: "Task 2",
  reading: "Passage 1",
  listening: "Part 1",
};

const SKILL_BUTTONS: Array<{
  key: ComposerSkill;
  label: string;
  Icon: typeof PenTool;
  on: string;
}> = [
  { key: "writing", label: "Writing", Icon: PenTool, on: "bg-[#fff3e4] border-[#ff9f38] text-[#c25e00]" },
  { key: "speaking", label: "Speaking", Icon: Mic, on: "bg-[#e3f7f6] border-[#2ec4b6] text-[#0f766e]" },
  { key: "reading", label: "Reading", Icon: BookOpen, on: "bg-[#e8f0ff] border-[#1d4ed8] text-[#1d4ed8]" },
  { key: "listening", label: "Listening", Icon: Headphones, on: "bg-[#f2edff] border-[#6d28d9] text-[#6d28d9]" },
];

function isRl(skill: string): boolean {
  return skill === "reading" || skill === "listening";
}

interface StudentOption {
  id: string;
  name: string;
  email: string;
  avatar_color: string;
}

interface LessonOption {
  id: string;
  order_index: number;
  title: string;
  skill: string;
  objectives: string;
  homework_suggestion: string;
}

export function AssignmentComposerView({
  classId,
  initialLessonId = "",
  initialStudentId = "",
  initialSkill,
}: {
  classId: string;
  initialLessonId?: string;
  initialStudentId?: string;
  initialSkill?: ComposerSkill;
}) {
  const router = useRouter();
  const [className, setClassName] = useState("");
  const [students, setStudents] = useState<StudentOption[]>([]);
  // Writing/Speaking lessons, and the Reading/Listening curriculum's lessons
  const [lessons, setLessons] = useState<LessonOption[]>([]);
  const [rlLessons, setRlLessons] = useState<LessonOption[]>([]);
  const [rlPerWeek, setRlPerWeek] = useState(2);
  const [ieltsLinked, setIeltsLinked] = useState(false);
  const [loading, setLoading] = useState(true);

  // Form fields (Google Classroom layout)
  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState("");
  const [skill, setSkill] = useState<ComposerSkill>(initialSkill ?? "writing");
  const [partOrTask, setPartOrTask] = useState(DEFAULT_PART[initialSkill ?? "writing"]);
  const [dueDate, setDueDate] = useState("");
  const [lessonId, setLessonId] = useState(initialLessonId);

  // Audience selector: all students OR specific checkboxes
  const [assignAll, setAssignAll] = useState(!initialStudentId);
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>(
    initialStudentId ? [initialStudentId] : []
  );

  // Google Docs attachment ("Tạo bản sao cho mỗi học sinh")
  const [templateDocUrl, setTemplateDocUrl] = useState("");
  const [templateDocTitle, setTemplateDocTitle] = useState("");
  const [makeCopyPerStudent, setMakeCopyPerStudent] = useState(initialSkill !== "speaking");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/classes/${classId}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json) {
          setClassName(json.classInfo?.name || "");
          setStudents(json.students || []);
          const ls = (json.lessons || []) as LessonOption[];
          const rls = (json.rlLessons || []) as LessonOption[];
          setLessons(ls);
          setRlLessons(rls);
          setRlPerWeek(Math.max(1, Number(json.classInfo?.rl_lessons_per_week) || 2));
          setIeltsLinked(Boolean(json.classInfo?.ielts_class_code));

          if (initialLessonId) {
            const ws = ls.find((l) => l.id === initialLessonId);
            const rl = ws ? null : rls.find((l) => l.id === initialLessonId);
            const matched = ws || rl;
            if (matched) {
              const s: ComposerSkill = rl
                ? matched.skill === "listening"
                  ? "listening"
                  : "reading"
                : matched.skill === "speaking"
                ? "speaking"
                : "writing";
              setSkill(s);
              setPartOrTask(DEFAULT_PART[s]);
              setTitle(`Bài tập · ${matched.title}`);
              setPrompt(matched.homework_suggestion || matched.objectives || "");
              setMakeCopyPerStudent(s !== "speaking");
            }
          }
          if (initialStudentId && json.students) {
            const st = (json.students as StudentOption[]).find(
              (s) => s.id === initialStudentId
            );
            if (st && !initialLessonId) {
              setTitle(`Bài luyện riêng · ${st.name}`);
            }
          }
        }
        setLoading(false);
      });
  }, [classId, initialLessonId, initialStudentId]);

  function pickSkill(next: ComposerSkill) {
    setSkill(next);
    setPartOrTask(DEFAULT_PART[next]);
    setMakeCopyPerStudent(next !== "speaking");
    // A lesson belongs to one curriculum: drop it when switching between the two
    if (isRl(next) !== isRl(skill)) setLessonId("");
  }

  const shownLessons = isRl(skill) ? rlLessons : lessons;
  const perWeek = isRl(skill) ? rlPerWeek : 2;

  function toggleStudent(id: string) {
    setAssignAll(false);
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleAssign(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!title.trim() || !prompt.trim()) {
      setError("Vui lòng nhập tiêu đề và hướng dẫn/đề bài.");
      return;
    }
    if (!assignAll && selectedStudentIds.length === 0) {
      setError("Vui lòng chọn ít nhất một học sinh.");
      return;
    }

    setSubmitting(true);
    const res = await fetch(`/api/classes/${classId}/assignments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: title.trim(),
        prompt: prompt.trim(),
        skill,
        partOrTask,
        dueDate: dueDate || null,
        classLessonId: lessonId || null,
        studentIds: assignAll ? undefined : selectedStudentIds,
        templateDocUrl: templateDocUrl.trim(),
        templateDocTitle: templateDocTitle.trim(),
        makeCopyPerStudent: Boolean(templateDocUrl.trim() && makeCopyPerStudent),
      }),
    });
    const json = await res.json();
    setSubmitting(false);
    if (!res.ok) {
      setError(json.error || "Không thể giao bài tập.");
      return;
    }

    router.push(`/teacher/classes/${classId}`);
    router.refresh();
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-16 rounded-3xl bg-white/70 animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 h-96 rounded-3xl bg-white/70 animate-pulse" />
          <div className="lg:col-span-4 h-96 rounded-3xl bg-white/70 animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleAssign} className="space-y-5 pb-10">
      {/* Google Classroom-style Top Bar */}
      <div className="card-soft px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 sticky top-16 z-20 bg-white/95 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <Link
            href={`/teacher/classes/${classId}`}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#eef9f9] text-[#355464] hover:bg-[#daf3f3] hover:text-[#163242] transition"
            title="Đóng và quay lại lớp"
          >
            <X className="h-5 w-5" />
          </Link>
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#2ec4b6] text-white shadow-xs">
              <ClipboardList className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-base font-extrabold text-[#163242] leading-tight">
                Giao bài tập mới
              </h1>
              <p className="text-xs font-semibold text-[#527182]">
                {className}
                {isRl(skill) && ieltsLinked && (
                  <>
                    {" · "}
                    <Link href={`/teacher/classes/${classId}?tab=rl`} className="font-bold text-[#1d4ed8] underline">
                      Giao đề trên IELTS DAT English
                    </Link>
                  </>
                )}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href={`/teacher/classes/${classId}`}
            className="rounded-full border border-[#cde6e8] bg-white px-4 py-2 text-xs font-bold text-[#527182] hover:bg-[#f4fbfb]"
          >
            Hủy
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="btn-tangerine inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-extrabold cursor-pointer"
          >
            <Send className="h-4 w-4" />
            {submitting
              ? "Đang giao bài..."
              : `Giao bài (${
                  assignAll ? students.length : selectedStudentIds.length
                } học sinh)`}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-bold text-red-700">
          {error}
        </div>
      )}

      {/* Main Google Classroom 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT MAIN CANVAS (8 cols) */}
        <div className="lg:col-span-8 space-y-5">
          {/* Title & Instructions Card */}
          <div className="card-soft p-6 space-y-5">
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-[#527182] mb-1.5">
                Tiêu đề bài tập *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  skill === "writing"
                    ? "VD: Đợt 2 · Writing Task 2: Education & Technology"
                    : skill === "speaking"
                    ? "VD: Đợt 2 · Speaking Part 2: Describe a memorable trip"
                    : skill === "reading"
                    ? "VD: Tuần 3 · Reading Passage 1: The History of Glass"
                    : "VD: Tuần 3 · Listening Part 2: Daily Routine"
                }
                className="pill-input w-full px-4 py-3 text-base font-bold text-[#163242]"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-[#527182] mb-1.5">
                Hướng dẫn &amp; Đề bài *
              </label>
              <textarea
                rows={7}
                required
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={
                  skill === "writing"
                    ? "Nhập đề bài Writing Task 1 / Task 2, yêu cầu số từ, lưu ý bố cục hoặc cấu trúc cần áp dụng..."
                    : skill === "speaking"
                    ? "Nhập câu hỏi Speaking Part 1 / Cue Card Part 2 / câu hỏi thảo luận Part 3 và thời lượng ghi âm mong muốn..."
                    : "Dặn học sinh làm phần nào, thời gian làm bài, ghi đáp án vào bản Google Docs rồi bấm Nộp bài..."
                }
                className="pill-input w-full px-4 py-3 text-sm leading-relaxed text-[#163242]"
              />
            </div>
          </div>

          {/* Google Docs Attachment & "Make a copy for each student" Card */}
          <div className="card-soft p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#e6f4ff] text-[#1a73e8]">
                  <FileText className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-[#163242]">
                    {skill === "writing"
                      ? "Đính kèm Google Docs làm bài (khuyên dùng cho Writing)"
                      : isRl(skill)
                      ? "Đính kèm Google Docs đề + phiếu trả lời"
                      : "Đính kèm Google Docs / Tài liệu hướng dẫn (tuỳ chọn)"}
                  </h2>
                  <p className="text-xs text-[#527182]">
                    Giống Google Classroom: tạo bản sao Google Docs riêng cho
                    từng học sinh để làm bài và nộp lại.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setTemplateDocUrl(
                    "https://docs.google.com/document/d/1DemoIeltsWritingTemplate/edit"
                  );
                  setTemplateDocTitle(
                    title.trim()
                      ? `${title.trim()} — Phiếu làm bài`
                      : "IELTS Writing Worksheet — Mẫu làm bài"
                  );
                  setMakeCopyPerStudent(true);
                }}
                className="inline-flex items-center gap-1 rounded-full bg-[#eef9f9] border border-[#cdeaea] px-3 py-1 text-[12px] font-extrabold text-[#0f766e] hover:border-[#2ec4b6] cursor-pointer"
              >
                <Sparkles className="h-3 w-3 text-[#ff9f38]" />
                Điền link Google Docs mẫu
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[#355464] mb-1">
                  Đường dẫn Google Docs mẫu
                </label>
                <div className="relative">
                  <Link2 className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6b8796]" />
                  <input
                    type="url"
                    value={templateDocUrl}
                    onChange={(e) => setTemplateDocUrl(e.target.value)}
                    placeholder="https://docs.google.com/document/d/..."
                    className="pill-input w-full pl-10 pr-4 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#355464] mb-1">
                  Tên hiển thị của tệp
                </label>
                <input
                  type="text"
                  value={templateDocTitle}
                  onChange={(e) => setTemplateDocTitle(e.target.value)}
                  placeholder={
                    isRl(skill) ? "VD: Phiếu trả lời Reading Passage 1" : "VD: Phiếu làm bài Writing Task 2"
                  }
                  className="pill-input w-full px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#355464] mb-1">
                  Chế độ chia sẻ cho học sinh
                </label>
                <select
                  value={makeCopyPerStudent ? "copy" : "view"}
                  onChange={(e) =>
                    setMakeCopyPerStudent(e.target.value === "copy")
                  }
                  className="pill-input w-full px-3.5 py-2 text-sm font-bold text-[#163242] bg-white"
                >
                  <option value="copy">
                    Tạo bản sao cho mỗi học sinh
                  </option>
                  <option value="view">Học sinh chỉ xem tệp</option>
                </select>
              </div>
            </div>

            {templateDocUrl.trim() && (
              <div className="rounded-2xl border border-[#cce4ff] bg-[#f4f9ff] p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1a73e8] text-white font-extrabold text-xs">
                    DOC
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold text-[#163242]">
                      {templateDocTitle.trim() ||
                        `${title.trim() || "Bài tập"} (Google Docs)`}
                    </p>
                    <p className="text-[12px] font-semibold text-[#1a73e8] flex items-center gap-1 mt-0.5">
                      <Copy className="h-3 w-3" />
                      {makeCopyPerStudent
                        ? "Mỗi học sinh sẽ nhận 1 bản sao Google Docs mang tên riêng để làm bài và nộp"
                        : "Học sinh mở xem tài liệu đính kèm"}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT SIDEBAR (4 cols — Google Classroom Settings Rail) */}
        <div className="lg:col-span-4 space-y-4">
          {/* Skill & Part/Task */}
          <div className="card-soft p-5 space-y-4">
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-[#527182] mb-2">
                Kỹ năng
              </label>
              <div className="grid grid-cols-2 gap-2">
                {SKILL_BUTTONS.map(({ key, label, Icon, on }) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={skill === key}
                    onClick={() => pickSkill(key)}
                    className={`flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-extrabold border transition cursor-pointer ${
                      skill === key ? `${on} shadow-xs` : "bg-white border-[#d8eeee] text-[#527182]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#355464] mb-1">
                Part / Task
              </label>
              <select
                value={partOrTask}
                onChange={(e) => setPartOrTask(e.target.value)}
                className="pill-input w-full px-3.5 py-2 text-sm font-bold bg-white"
              >
                {PART_OPTIONS[skill].map((p) => (
                  <option key={p} value={p}>
                    {skill === "speaking" ? `Speaking ${p}` : skill === "writing" ? `Writing ${p}` : p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#355464] mb-1 flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-[#2ec4b6]" />
                Hạn nộp (Due)
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="pill-input w-full px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#355464] mb-1">
                Chủ đề / buổi trong giáo trình
              </label>
              <select
                value={lessonId}
                onChange={(e) => setLessonId(e.target.value)}
                className="pill-input w-full px-3 py-2 text-xs font-semibold bg-white"
              >
                <option value="">-- Không gắn buổi cụ thể --</option>
                {shownLessons.map((l, idx) => (
                  <option key={l.id} value={l.id}>
                    Tuần {Math.floor(idx / perWeek) + 1} · Buổi {l.order_index}:{" "}
                    {l.title.replace(/^(buổi|lesson)\s*\d+\s*[:.\-–—]\s*/i, "")}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Audience ("Dành cho") */}
          <div className="card-soft p-5 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-extrabold uppercase tracking-wider text-[#527182] flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-[#ff9f38]" />
                Dành cho
              </label>
              <span className="text-[12px] font-bold text-[#0f766e]">
                {assignAll ? students.length : selectedStudentIds.length}/
                {students.length} học sinh
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setAssignAll(true);
                setSelectedStudentIds([]);
              }}
              className={`w-full flex items-center justify-between rounded-2xl border px-3.5 py-2.5 text-xs font-extrabold transition cursor-pointer ${
                assignAll
                  ? "border-[#2ec4b6] bg-[#eef9f9] text-[#163242]"
                  : "border-[#e0f0f0] bg-white text-[#527182]"
              }`}
            >
              <span>Tất cả học sinh trong lớp</span>
              {assignAll && <Check className="h-4 w-4 text-[#0f766e]" />}
            </button>

            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
              {students.map((s) => {
                const checked = assignAll || selectedStudentIds.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => toggleStudent(s.id)}
                    className={`w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition cursor-pointer ${
                      !assignAll && checked
                        ? "border-[#ff9f38] bg-[#fff8ef] font-bold text-[#163242]"
                        : "border-[#ebf5f5] bg-white text-[#355464] hover:border-[#cde6e8]"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-extrabold text-white"
                        style={{ backgroundColor: s.avatar_color }}
                      >
                        {s.name.slice(0, 1).toUpperCase()}
                      </span>
                      <span className="truncate">{s.name}</span>
                    </span>
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        checked
                          ? "bg-[#2ec4b6] border-[#2ec4b6] text-white"
                          : "border-[#cde6e8]"
                      }`}
                    >
                      {checked && <Check className="h-3 w-3" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
