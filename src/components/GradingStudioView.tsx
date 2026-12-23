"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { attachUpload } from "@/lib/upload-client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Columns2,
  Download,
  ExternalLink,
  FileText,
  Lock,
  Plus,
  Quote,
  Save,
  Send,
  Sparkles,
  Target,
  Trash2,
  Upload,
} from "lucide-react";
import { askConfirm } from "./ConfirmDialog";
import { SpeakingAiPanel, type SpeakingDraftForForm } from "./SpeakingAiPanel";
import { AssignmentStatusBadge, SkillBadge } from "./StatusBadge";
import {
  HighlightedEssay,
  SmoothAudioPlayer,
  type SmoothAudioHandle,
} from "./FeedbackCanvasHelpers";
import {
  ASSIGNMENT_STATUS_LABELS,
  SPEAKING_CRITERIA,
  WRITING_CRITERIA,
  type AssignmentStatus,
  type FeedbackAnchor,
  type RecheckOutcome,
} from "@/lib/types";

const SKILL_NAME: Record<string, string> = {
  speaking: "Speaking",
  writing: "Writing",
  reading: "Reading",
  listening: "Listening",
};

interface SubmissionVersion {
  id: string;
  version_number: number;
  content_text: string;
  external_url: string;
  audio_file_id: string | null;
  audio_original_name: string | null;
  submitted_at: string;
}

interface FeedbackItem {
  id: string;
  submission_version_id: string | null;
  status: "draft" | "sent";
  strengths: string;
  areas_to_improve: string;
  next_action_goal: string;
  anchors: FeedbackAnchor[];
  criteria_scores: Record<string, number | null> | null;
  require_revision: number;
  recheck_outcome: RecheckOutcome | null;
  teacher_private_note: string;
  feedback_file_id?: string | null;
  feedback_file_name?: string | null;
  sent_at: string | null;
  created_at: string;
}

interface GradingPayload {
  detail: {
    id: string;
    assignment_id: string;
    student_id: string;
    class_id: string;
    status: string;
    student_doc_url?: string;
    template_doc_title?: string;
    make_copy_per_student?: number;
    title: string;
    prompt: string;
    skill: "speaking" | "writing" | "reading" | "listening";
    part_or_task: string;
    due_date: string | null;
    score?: number | null;
    score_total?: number | null;
    student_name: string;
    student_avatar_color: string;
    class_name: string;
    student_target_band: string | null;
  };
  versions: SubmissionVersion[];
  feedbacks: FeedbackItem[];
  latestSkillGoal: {
    next_action_goal: string;
    assignment_title: string;
    sent_at: string;
  } | null;
  siblings: Array<{
    id: string;
    student_id: string;
    student_name: string;
    status: string;
  }>;
}

export function GradingStudioView({
  studentAssignmentId,
}: {
  studentAssignmentId: string;
}) {
  const router = useRouter();
  const audioHandleRef = useRef<SmoothAudioHandle | null>(null);
  const areasInputRef = useRef<HTMLTextAreaElement | null>(null);

  const [data, setData] = useState<GradingPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [showPrompt, setShowPrompt] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [selectedVersionIdx, setSelectedVersionIdx] = useState(0);

  // Progressive disclosure in right form
  const [showScores, setShowScores] = useState(false);
  const [showPrivateNote, setShowPrivateNote] = useState(false);
  const [showManualAnchor, setShowManualAnchor] = useState(false);

  // Unsaved navigation modal
  const [pendingNavTargetId, setPendingNavTargetId] = useState<string | null>(
    null
  );

  // Feedback form state
  const [editingFeedbackId, setEditingFeedbackId] = useState<string | undefined>(
    undefined
  );
  const [strengths, setStrengths] = useState("");
  const [areasToImprove, setAreasToImprove] = useState("");
  const [nextActionGoal, setNextActionGoal] = useState("");
  const [anchors, setAnchors] = useState<FeedbackAnchor[]>([]);
  const [manualRef, setManualRef] = useState("");
  const [manualNote, setManualNote] = useState("");
  const [criteriaScores, setCriteriaScores] = useState<Record<string, string>>(
    {}
  );
  const [requireRevision, setRequireRevision] = useState(true);
  const [recheckOutcome, setRecheckOutcome] = useState<RecheckOutcome | "">("");
  const [privateNote, setPrivateNote] = useState("");
  const [feedbackDocFile, setFeedbackDocFile] = useState<File | null>(null);
  const [existingFeedbackFileId, setExistingFeedbackFileId] = useState<string | null>(null);
  const [existingFeedbackFileName, setExistingFeedbackFileName] = useState<string | null>(null);

  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/student-assignments/${studentAssignmentId}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const json = (await res.json()) as GradingPayload;
      setData(json);
      const vLen = json.versions.length;
      setSelectedVersionIdx(Math.max(0, vLen - 1));
      setCompareMode(vLen >= 2 && json.detail.status === "pending_recheck");

      const existingDraft = [...json.feedbacks]
        .reverse()
        .find((f) => f.status === "draft");
      if (existingDraft) {
        setEditingFeedbackId(existingDraft.id);
        setStrengths(existingDraft.strengths || "");
        setAreasToImprove(existingDraft.areas_to_improve || "");
        setNextActionGoal(existingDraft.next_action_goal || "");
        setAnchors(existingDraft.anchors || []);
        setRequireRevision(Boolean(existingDraft.require_revision));
        setRecheckOutcome(existingDraft.recheck_outcome || "");
        setPrivateNote(existingDraft.teacher_private_note || "");
        const scoresObj: Record<string, string> = {};
        let hasAnyScore = false;
        if (existingDraft.criteria_scores) {
          for (const [k, v] of Object.entries(existingDraft.criteria_scores)) {
            if (v !== null && v !== undefined) {
              scoresObj[k] = String(v);
              hasAnyScore = true;
            }
          }
        }
        setCriteriaScores(scoresObj);
        setShowScores(hasAnyScore);
        setShowPrivateNote(Boolean(existingDraft.teacher_private_note?.trim()));
        setFeedbackDocFile(null);
        setExistingFeedbackFileId(existingDraft.feedback_file_id || null);
        setExistingFeedbackFileName(existingDraft.feedback_file_name || null);
      } else {
        const rl = json.detail.skill === "reading" || json.detail.skill === "listening";
        const d = json.detail;
        setEditingFeedbackId(undefined);
        setStrengths("");
        setAreasToImprove("");
        setNextActionGoal("");
        setAnchors([]);
        // Reading/Listening: start from the score already given, if any
        setCriteriaScores(
          rl && typeof d.score === "number" && typeof d.score_total === "number"
            ? { correct: String(d.score), total: String(d.score_total) }
            : {}
        );
        setRequireRevision(!rl);
        setRecheckOutcome("");
        setPrivateNote("");
        setShowScores(rl);
        setShowPrivateNote(false);
        setFeedbackDocFile(null);
        setExistingFeedbackFileId(null);
        setExistingFeedbackFileName(null);
      }
      setIsDirty(false);
    }
    setLoading(false);
  }, [studentAssignmentId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // All active anchors across current form + sent feedbacks so highlights & pins stay alive
  const allVisibleAnchors = useMemo(() => {
    const sent =
      data?.feedbacks
        .filter((f) => f.status === "sent")
        .flatMap((f) => f.anchors) ?? [];
    return [...sent, ...anchors];
  }, [data, anchors]);

  function addAnchor(type: "timestamp" | "quote", refVal: string, noteVal = "") {
    if (!refVal.trim()) return;
    setAnchors((prev) => [
      ...prev,
      { type, ref: refVal.trim(), note: noteVal.trim() || undefined },
    ]);
    setManualRef("");
    setManualNote("");
    setIsDirty(true);
    setTimeout(() => areasInputRef.current?.focus(), 60);
  }

  function seekAudio(ts: string) {
    audioHandleRef.current?.seekToTimestamp(ts);
  }

  /** Copies the machine's draft into the form. Nothing is saved until the teacher does it. */
  async function fillFromSpeakingDraft(d: SpeakingDraftForForm): Promise<boolean> {
    const hasText = Boolean(
      strengths.trim() || areasToImprove.trim() || nextActionGoal.trim() || anchors.length > 0
    );
    if (hasText) {
      const ok = await askConfirm({
        title: "Thay nội dung đang có?",
        message: "Khung nhận xét đã có chữ. Bản nháp của máy sẽ thay toàn bộ nhận xét và mốc thời gian.",
        confirmLabel: "Thay",
      });
      if (!ok) return false;
    }
    setStrengths(d.strengths);
    setAreasToImprove(d.areas);
    setNextActionGoal(d.next);
    setAnchors(d.anchors);
    if (d.scores) {
      setCriteriaScores(d.scores);
      setShowScores(true);
    }
    setIsDirty(true);
    setTimeout(
      () => areasInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }),
      60
    );
    return true;
  }

  const saveFeedback = useCallback(
    async (status: "draft" | "sent"): Promise<boolean> => {
      if (!data) return false;
      setSaving(true);
      setToast("");

      // Reading/Listening: number of correct answers out of the total, both or neither
      const rl = data.detail.skill === "reading" || data.detail.skill === "listening";
      let rlScore: { correct: number; total: number } | null = null;
      if (rl) {
        const c = (criteriaScores.correct ?? "").trim();
        const t = (criteriaScores.total ?? "").trim();
        if (c !== "" || t !== "") {
          const correct = Number(c);
          const total = Number(t);
          if (c === "" || t === "" || !Number.isInteger(correct) || !Number.isInteger(total)) {
            setSaving(false);
            setToast("Nhập cả số câu đúng và tổng số câu (số nguyên).");
            return false;
          }
          if (total < 1 || correct < 0 || correct > total) {
            setSaving(false);
            setToast("Số câu đúng phải từ 0 tới tổng số câu.");
            return false;
          }
          rlScore = { correct, total };
        }
      }

      // Convert criteria scores: empty string -> null (NEVER 0!)
      const parsedScores: Record<string, number | null> = {};
      let hasScore = false;
      for (const [k, raw] of Object.entries(rl ? {} : criteriaScores)) {
        const trimmed = raw.trim();
        if (trimmed === "") {
          parsedScores[k] = null;
        } else {
          const num = Number(trimmed);
          if (!Number.isNaN(num)) {
            parsedScores[k] = num;
            hasScore = true;
          }
        }
      }

      const latestVersion =
        data.versions.length > 0
          ? data.versions[data.versions.length - 1]
          : null;

      const payloadObj = {
        feedbackId: editingFeedbackId,
        submissionVersionId: latestVersion?.id ?? null,
        status,
        strengths,
        areasToImprove,
        nextActionGoal,
        anchors,
        criteriaScores: hasScore ? parsedScores : null,
        rlScore,
        requireRevision,
        recheckOutcome: recheckOutcome || null,
        teacherPrivateNote: privateNote,
        existingFeedbackFileId,
      };

      let res: Response;
      if (feedbackDocFile) {
        const fd = new FormData();
        fd.append("payload", JSON.stringify(payloadObj));
        try {
          await attachUpload(fd, "feedbackFile", feedbackDocFile, studentAssignmentId, "feedback");
        } catch (err) {
          setSaving(false);
          setToast(err instanceof Error ? err.message : "Không thể tải file sửa bài.");
          return false;
        }
        res = await fetch(
          `/api/student-assignments/${studentAssignmentId}/feedback`,
          {
            method: "POST",
            body: fd,
          }
        );
      } else {
        res = await fetch(
          `/api/student-assignments/${studentAssignmentId}/feedback`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payloadObj),
          }
        );
      }
      const json = await res.json();
      setSaving(false);
      if (!res.ok) {
        setToast(json.error || "Không thể lưu feedback.");
        return false;
      }

      setIsDirty(false);
      setToast(
        status === "draft"
          ? "Đã lưu nháp feedback (học sinh chưa thấy)."
          : "Đã gửi feedback cho học sinh!"
      );
      await loadData();
      return true;
    },
    [
      data,
      criteriaScores,
      studentAssignmentId,
      editingFeedbackId,
      strengths,
      areasToImprove,
      nextActionGoal,
      anchors,
      requireRevision,
      recheckOutcome,
      privateNote,
      feedbackDocFile,
      existingFeedbackFileId,
      loadData,
    ]
  );

  // Keyboard shortcuts: Ctrl+S to save draft, Ctrl+Enter to send
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (!saving) saveFeedback("draft");
      } else if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        if (!saving) saveFeedback("sent");
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [saveFeedback, saving]);

  function requestNavigateToStudent(targetSaId: string) {
    if (targetSaId === studentAssignmentId) return;
    if (isDirty) {
      setPendingNavTargetId(targetSaId);
      return;
    }
    router.push(`/teacher/grading/${targetSaId}`);
  }

  async function handleSendAndNext(nextId: string) {
    const ok = await saveFeedback("sent");
    if (ok) {
      router.push(`/teacher/grading/${nextId}`);
    }
  }

  if (!loading && !data) {
    return (
      <div className="card-soft mx-auto max-w-lg space-y-3 p-8 text-center">
        <h1 className="text-lg font-extrabold text-[#163242]">Không mở được bài này</h1>
        <p className="text-sm text-[#527182]">
          Bài tập có thể đã được xóa, hoặc mạng đang lỗi.
        </p>
        <a
          href="/teacher/homework"
          className="btn-mint inline-flex min-h-11 items-center rounded-full px-5 text-sm font-extrabold"
        >
          Về trang Bài tập
        </a>
      </div>
    );
  }

  if (loading || !data) {
    return (
      <div className="space-y-4">
        <div className="h-16 rounded-3xl bg-white/70 animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 h-96 rounded-3xl bg-white/70 animate-pulse" />
          <div className="lg:col-span-6 h-96 rounded-3xl bg-white/70 animate-pulse" />
        </div>
      </div>
    );
  }

  const { detail, versions, feedbacks, latestSkillGoal, siblings } = data;
  const isSpeaking = detail.skill === "speaking";
  const isRlDocs = detail.skill === "reading" || detail.skill === "listening";
  const criteriaList = isSpeaking ? SPEAKING_CRITERIA : WRITING_CRITERIA;
  const currentIdx = siblings.findIndex((s) => s.id === detail.id);
  const nextSibling =
    siblings.length > 1
      ? siblings[(currentIdx + 1) % siblings.length]
      : null;

  const activeVersion = versions[selectedVersionIdx] ?? null;
  const isRecheckMode =
    versions.length >= 2 || detail.status === "pending_recheck";
  const sentFeedbacks = feedbacks.filter((f) => f.status === "sent");
  // Comparing shows the first and last version; the player that seeks is the last one
  const heardVersion =
    compareMode && versions.length >= 2 ? versions[versions.length - 1] : activeVersion;

  return (
    <div className="space-y-4">
      {/* Compact Sticky Top Studio Bar */}
      <div className="card-soft px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <Link
            href={`/teacher/classes/${detail.class_id}`}
            className="inline-flex items-center gap-1 rounded-full bg-[#eef9f9] px-3 py-1.5 text-xs font-bold text-[#163242] hover:bg-[#daf3f3] transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{detail.class_name}</span>
          </Link>

          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white shadow-xs"
              style={{ backgroundColor: detail.student_avatar_color }}
            >
              {detail.student_name.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/teacher/classes/${detail.class_id}/students/${detail.student_id}`}
                  className="text-sm font-extrabold text-[#163242] hover:text-[#0f766e] hover:underline truncate"
                >
                  {detail.student_name}
                </Link>
                <AssignmentStatusBadge status={detail.status} />
                <SkillBadge
                  skill={detail.skill}
                  partOrTask={detail.part_or_task}
                />
              </div>
              <p className="text-[12px] font-medium text-[#527182] truncate">
                {detail.title}
                {siblings.length > 1
                  ? ` · Học sinh ${currentIdx + 1}/${siblings.length}`
                  : ""}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {siblings.length > 1 && (
            <select
              value={detail.id}
              onChange={(e) => requestNavigateToStudent(e.target.value)}
              className="pill-input px-3 py-1.5 text-xs font-bold bg-white"
            >
              {siblings.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.student_name} (
                  {ASSIGNMENT_STATUS_LABELS[s.status as AssignmentStatus] ??
                    s.status}
                  )
                </option>
              ))}
            </select>
          )}
          {nextSibling && (
            <button
              type="button"
              onClick={() => requestNavigateToStudent(nextSibling.id)}
              className="btn-mint inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold cursor-pointer"
            >
              Học sinh tiếp theo (
              {nextSibling.student_name.split(" ").slice(-1)[0]})
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Smooth Toast Notification */}
      {toast && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-bold text-emerald-800 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {toast}
          </span>
          <button
            type="button"
            onClick={() => setToast("")}
            className="text-emerald-700/70 hover:text-emerald-900 text-xs font-extrabold cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Dual-Pane Studio: Left = Student Submission, Right = Sticky Feedback Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN */}
        <div className="lg:col-span-6 space-y-4">
          {/* Collapsible Prompt Strip */}
          <div className="card-soft overflow-hidden">
            <button
              type="button"
              onClick={() => setShowPrompt((v) => !v)}
              className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[#f7fcfc] transition cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="h-4 w-4 shrink-0 text-[#2ec4b6]" />
                <span className="text-xs font-extrabold text-[#163242] shrink-0">
                  Đề bài:
                </span>
                <span className="text-xs text-[#527182] truncate">
                  {detail.prompt.replace(/\s+/g, " ")}
                </span>
              </div>
              <span className="inline-flex items-center gap-1 shrink-0 text-[12px] font-bold text-[#0f766e]">
                {showPrompt ? "Thu gọn" : "Xem đầy đủ"}
                {showPrompt ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </span>
            </button>
            {showPrompt && (
              <div className="border-t border-[#e5f3f3] bg-[#f7fcfc] px-4 py-3.5 whitespace-pre-line text-xs leading-relaxed text-[#2b4858]">
                {detail.prompt}
              </div>
            )}
          </div>

          {/* Student's Personal Google Docs Copy Card (when assigned via Google Docs copy) */}
          {detail.student_doc_url && (
            <div className="rounded-2xl border border-[#cce4ff] bg-[#f4f9ff] px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1a73e8] text-white font-extrabold text-[12px]">
                  DOC
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-extrabold text-[#163242]">
                    {detail.student_name} —{" "}
                    {detail.template_doc_title || detail.title}
                  </p>
                  <p className="text-[12px] font-semibold text-[#1a73e8]">
                    {detail.make_copy_per_student
                      ? "Bản sao Google Docs riêng của học sinh"
                      : "Tài liệu Google Docs đính kèm"}
                  </p>
                </div>
              </div>
              <a
                href={detail.student_doc_url}
                target="_blank"
                rel="noreferrer"
                className="shrink-0 inline-flex items-center gap-1 rounded-full bg-[#1a73e8] px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-[#155db8] transition"
              >
                Mở Docs <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          )}

          {/* Student Submission Workspace */}
          <div className="card-soft p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-extrabold text-[#163242]">
                  Bài làm của học sinh
                </h2>
                <span className="rounded-full bg-[#eef9f9] px-2.5 py-0.5 text-[12px] font-bold text-[#0f766e]">
                  {versions.length} phiên bản
                </span>
              </div>

              {versions.length >= 2 && (
                <button
                  type="button"
                  onClick={() => setCompareMode((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold border transition cursor-pointer ${
                    compareMode
                      ? "bg-[#163242] text-white border-[#163242] shadow-xs"
                      : "bg-white text-[#163242] border-[#cde6e8] hover:border-[#2ec4b6]"
                  }`}
                >
                  <Columns2 className="h-3.5 w-3.5" />
                  {compareMode
                    ? "Đang so sánh V1 & Bản sửa"
                    : "So sánh Bài gốc & Bản sửa"}
                </button>
              )}
            </div>

            {versions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#bfe3e3] bg-[#f7fcfc] p-6 text-center space-y-1.5">
                <p className="text-sm font-bold text-[#163242]">
                  Học sinh chưa nộp file / bài viết.
                </p>
                <p className="text-xs text-[#527182]">
                  Bạn vẫn có thể ghi và gửi feedback trực tiếp ở khung bên phải
                  (ví dụ sau lượt Speaking trực tiếp trên lớp).
                </p>
              </div>
            ) : compareMode && versions.length >= 2 ? (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                {[versions[0], versions[versions.length - 1]].map((ver, i) => (
                  <div
                    key={ver.id}
                    className={`rounded-2xl border p-3.5 space-y-2.5 ${
                      i === 1
                        ? "border-[#2ec4b6] bg-[#f2fbfb]/60"
                        : "border-[#d8eeee] bg-[#fafefe]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[12px] font-extrabold text-white ${
                          i === 1 ? "bg-[#0f766e]" : "bg-[#163242]"
                        }`}
                      >
                        {ver.version_number === 1
                          ? "Bài gốc (V1)"
                          : `Bản sửa V${ver.version_number}`}
                      </span>
                      <span className="text-[12px] font-semibold text-[#5c7b8c]">
                        {ver.submitted_at.slice(0, 10)}
                      </span>
                    </div>

                    {ver.audio_file_id && (
                      <SmoothAudioPlayer
                        ref={i === 1 ? audioHandleRef : undefined}
                        src={`/api/files/${ver.audio_file_id}`}
                        fileName={ver.audio_original_name}
                        anchors={allVisibleAnchors}
                        compact
                        onCaptureTimestamp={
                          i === 1
                            ? (ts) => addAnchor("timestamp", ts)
                            : undefined
                        }
                      />
                    )}

                    {ver.content_text &&
                      (isSpeaking ? (
                        <div className="rounded-xl bg-white border border-[#e0f0f0] p-3 text-xs leading-relaxed text-[#355464]">
                          {ver.content_text}
                        </div>
                      ) : (
                        <HighlightedEssay
                          text={ver.content_text}
                          anchors={allVisibleAnchors}
                          compareAgainstText={
                            i === 1 ? versions[0].content_text : undefined
                          }
                          onQuoteSelect={(q) => addAnchor("quote", q)}
                          compact
                        />
                      ))}

                    {ver.external_url && (
                      <a
                        href={ver.external_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#0f766e] hover:underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5" /> Mở link đính
                        kèm
                      </a>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              activeVersion && (
                <div className="space-y-3.5">
                  {versions.length > 1 && (
                    <div className="flex flex-wrap gap-1.5">
                      {versions.map((v, idx) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setSelectedVersionIdx(idx)}
                          className={`rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${
                            idx === selectedVersionIdx
                              ? "bg-[#2ec4b6] text-white shadow-xs"
                              : "bg-[#eef9f9] text-[#355464] hover:bg-[#daf3f3]"
                          }`}
                        >
                          {v.version_number === 1
                            ? "Bài gốc (V1)"
                            : `Bản sửa V${v.version_number}`}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Interactive Smooth Audio Deck for Speaking */}
                  {activeVersion.audio_file_id && (
                    <SmoothAudioPlayer
                      ref={audioHandleRef}
                      src={`/api/files/${activeVersion.audio_file_id}`}
                      fileName={activeVersion.audio_original_name}
                      anchors={allVisibleAnchors}
                      onCaptureTimestamp={(ts) => addAnchor("timestamp", ts)}
                    />
                  )}

                  {/* External Link */}
                  {activeVersion.external_url && (
                    <a
                      href={activeVersion.external_url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between rounded-2xl border border-[#cde6e8] bg-[#f8fdfd] px-4 py-2.5 text-xs font-bold text-[#0f766e] hover:border-[#2ec4b6] transition"
                    >
                      <span className="truncate">
                        Link ngoài: {activeVersion.external_url}
                      </span>
                      <span className="inline-flex items-center gap-1 shrink-0 ml-2">
                        Mở tab mới <ExternalLink className="h-3.5 w-3.5" />
                      </span>
                    </a>
                  )}

                  {/* Writing Canvas with Inline Highlighting & Instant Selection Quote */}
                  {activeVersion.content_text &&
                    (isSpeaking ? (
                      <div className="rounded-2xl border border-[#d8eeee] bg-[#fafefe] p-4 space-y-1">
                        <p className="text-[12px] font-extrabold uppercase tracking-wide text-[#5c7b8c]">
                          Ghi chú kèm bản thu
                        </p>
                        <p className="whitespace-pre-line text-sm leading-relaxed text-[#163242]">
                          {activeVersion.content_text}
                        </p>
                      </div>
                    ) : (
                      <HighlightedEssay
                        text={activeVersion.content_text}
                        anchors={allVisibleAnchors}
                        onQuoteSelect={(q) => addAnchor("quote", q)}
                      />
                    ))}
                </div>
              )
            )}
          </div>

          {/* Gemini listens and drafts; the teacher checks and sends */}
          {isSpeaking && heardVersion && (
            <SpeakingAiPanel
              key={heardVersion.id}
              studentAssignmentId={detail.id}
              versionId={heardVersion.id}
              hasAudio={Boolean(heardVersion.audio_file_id)}
              studentName={detail.student_name}
              onSeek={seekAudio}
              onUse={fillFromSpeakingDraft}
            />
          )}

          {/* Previous Sent Feedback History */}
          {sentFeedbacks.length > 0 && (
            <div className="card-soft p-5 space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#527182]">
                Feedback đã gửi trước đó ({sentFeedbacks.length})
              </h3>
              {sentFeedbacks.map((fb) => (
                <div
                  key={fb.id}
                  className="rounded-2xl border border-[#d8eeee] bg-[#f9fdfd] p-4 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#0f766e]">
                      Đã gửi {fb.sent_at?.slice(0, 10)}
                    </span>
                    {fb.recheck_outcome && (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[12px] font-extrabold ${
                          fb.recheck_outcome === "improved"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {fb.recheck_outcome === "improved"
                          ? "✓ Đã cải thiện"
                          : "↻ Cần luyện tiếp"}
                      </span>
                    )}
                  </div>
                  {fb.strengths && (
                    <p className="leading-relaxed">
                      <strong className="text-emerald-700">
                        Điểm làm tốt:
                      </strong>{" "}
                      {fb.strengths}
                    </p>
                  )}
                  {fb.areas_to_improve && (
                    <p className="leading-relaxed">
                      <strong className="text-orange-700">Chỗ cần sửa:</strong>{" "}
                      {fb.areas_to_improve}
                    </p>
                  )}
                  {fb.anchors.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {fb.anchors.map((a, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() =>
                            a.type === "timestamp" ? seekAudio(a.ref) : undefined
                          }
                          className="inline-flex items-center gap-1 rounded-full bg-white border border-[#cde6e8] px-2.5 py-0.5 text-[12px] font-bold text-[#163242] hover:border-[#ff9f38] transition cursor-pointer"
                        >
                          {a.type === "timestamp" ? (
                            <Clock className="h-3 w-3 text-[#ff9f38]" />
                          ) : (
                            <Quote className="h-3 w-3 text-[#2ec4b6]" />
                          )}
                          <span className="max-w-[260px] truncate">{a.ref}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {fb.next_action_goal && (
                    <p className="rounded-xl bg-[#fff8ef] border border-[#ffe1be] p-2.5 font-semibold text-[#163242]">
                      <strong className="text-[#c25e00]">Việc cần làm:</strong>{" "}
                      {fb.next_action_goal}
                    </p>
                  )}
                  {fb.feedback_file_id && (
                    <a
                      href={`/api/files/${fb.feedback_file_id}?download=1`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#eef6ff] border border-[#c7e0ff] px-3 py-1.5 text-xs font-extrabold text-[#1a56b8] hover:bg-[#dfeeff] transition"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {fb.feedback_file_name || "Tải file Word sửa bài"}
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Sticky Focus Feedback Studio */}
        <div className="lg:col-span-6 lg:sticky lg:top-20 space-y-3.5">
          {/* Compact Latest Skill Goal Strip */}
          <div className="rounded-2xl bg-[#fff7ec] border border-[#ffd8ad] px-4 py-3 flex items-start gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#ff9f38] text-white mt-0.5">
              <Target className="h-4 w-4" />
            </span>
            <div className="min-w-0 text-xs">
              <p className="font-extrabold uppercase tracking-wider text-[12px] text-[#c25e00]">
                Mục tiêu gần nhất ({SKILL_NAME[detail.skill] ?? "Writing"})
              </p>
              {latestSkillGoal ? (
                <p className="mt-0.5 text-xs font-bold text-[#163242] leading-snug">
                  {latestSkillGoal.next_action_goal}
                </p>
              ) : (
                <p className="mt-0.5 text-[#7c5c3b]">
                  Chưa có mục tiêu trước đó cho kỹ năng này.
                </p>
              )}
            </div>
          </div>

          {/* Main Concise 3-Field Feedback Form */}
          <div className="card-soft overflow-hidden">
            <div className="p-4 sm:p-5 space-y-3.5 max-h-[calc(100vh-18rem)] overflow-y-auto">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[#163242] flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#ff9f38]" />
                  {editingFeedbackId
                    ? "Đang sửa bản Nháp"
                    : isRecheckMode
                    ? "Nhận xét kiểm tra bản sửa"
                    : "Ghi Feedback nhanh"}
                </h3>
                <div className="flex items-center gap-2">
                  {isDirty && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[12px] font-extrabold text-amber-800">
                      Chưa lưu
                    </span>
                  )}
                  <span className="hidden sm:inline text-[12px] font-semibold text-[#6b8796]">
                    Ctrl+S lưu nháp · Ctrl+Enter gửi
                  </span>
                </div>
              </div>

              {/* Word / Doc Graded File Attachment (especially for Writing grading skill!) */}
              {!isSpeaking && (
                <div className="rounded-2xl border border-[#cce4ff] bg-[#f5faff] p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#155db8] flex items-center gap-1.5">
                      <FileText className="h-4 w-4" />
                      Đính kèm file Word/Doc đã chấm cho học sinh
                    </span>
                    {(feedbackDocFile || existingFeedbackFileName) && (
                      <button
                        type="button"
                        onClick={() => {
                          setFeedbackDocFile(null);
                          setExistingFeedbackFileId(null);
                          setExistingFeedbackFileName(null);
                          setIsDirty(true);
                        }}
                        className="text-[12px] font-bold text-red-600 hover:underline cursor-pointer"
                      >
                        Gỡ file
                      </button>
                    )}
                  </div>
                  <label className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#9cc9ff] bg-white px-3 py-2.5 text-xs font-extrabold text-[#155db8] hover:bg-[#eef6ff] transition cursor-pointer">
                    <Upload className="h-4 w-4 shrink-0" />
                    <span className="truncate">
                      {feedbackDocFile
                        ? `Đã chọn: ${feedbackDocFile.name}`
                        : existingFeedbackFileName
                        ? `Đang đính kèm: ${existingFeedbackFileName} (bấm để thay)`
                        : "Chọn file Word/Doc sửa bài (.docx, .doc, .pdf)"}
                    </span>
                    <input
                      type="file"
                      accept=".docx,.doc,.pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/pdf"
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        setFeedbackDocFile(f);
                        if (f) setIsDirty(true);
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
              )}

              {/* 1. Điểm làm tốt */}
              <div>
                <label className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-800 mb-1">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[12px]">
                    1
                  </span>
                  Điểm làm tốt
                </label>
                <textarea
                  rows={2}
                  value={strengths}
                  onChange={(e) => {
                    setStrengths(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder="Ghi nhận cụ thể điều học sinh làm tốt ở lần này..."
                  className="pill-input w-full px-3.5 py-2 text-sm leading-relaxed"
                />
              </div>

              {/* 2. Chỗ cần sửa + Anchors */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-xs font-extrabold text-orange-800">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-orange-100 text-[12px]">
                      2
                    </span>
                    Chỗ cần sửa
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowManualAnchor((v) => !v)}
                    className="text-[12px] font-bold text-[#0f766e] hover:underline cursor-pointer"
                  >
                    {showManualAnchor
                      ? "Ẩn nhập thủ công"
                      : isSpeaking
                      ? "+ Nhập mốc thời gian"
                      : "+ Nhập trích dẫn thủ công"}
                  </button>
                </div>

                <textarea
                  ref={areasInputRef}
                  rows={3}
                  value={areasToImprove}
                  onChange={(e) => {
                    setAreasToImprove(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder={
                    isSpeaking
                      ? "VD: Ở 0:42, em nói rất thích địa điểm nhưng chưa giải thích vì sao..."
                      : isRlDocs
                      ? "VD: Sai 3 câu True/False/Not Given vì nhầm NOT GIVEN với FALSE..."
                      : "VD: Body 1 chuyển từ học online linh hoạt sang học hiệu quả hơn mà thiếu bước giải thích..."
                  }
                  className="pill-input w-full px-3.5 py-2 text-sm leading-relaxed"
                />

                {/* Attached Timestamp / Quote Chips */}
                {anchors.length > 0 && (
                  <div className="space-y-1.5">
                    {anchors.map((a, idx) => (
                      <div
                        key={idx}
                        className="flex items-start justify-between gap-2 rounded-xl bg-amber-50/75 border border-amber-200/90 px-3 py-1.5 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            a.type === "timestamp" ? seekAudio(a.ref) : undefined
                          }
                          className="min-w-0 text-left flex-1 cursor-pointer"
                        >
                          <span className="font-extrabold text-[#c25e00]">
                            {a.type === "timestamp"
                              ? `⏱ ${a.ref}`
                              : `“${a.ref}”`}
                          </span>
                          {a.note && (
                            <span className="ml-1.5 text-[#527182]">
                              — {a.note}
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAnchors(anchors.filter((_, i) => i !== idx));
                            setIsDirty(true);
                          }}
                          className="text-slate-400 hover:text-red-500 p-0.5 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {showManualAnchor && (
                  <div className="flex flex-wrap gap-2 rounded-2xl bg-[#f4fbfb] border border-[#d8eeee] p-2.5">
                    <input
                      type="text"
                      value={manualRef}
                      onChange={(e) => setManualRef(e.target.value)}
                      placeholder={
                        isSpeaking
                          ? "Mốc thời gian (VD: 0:42)"
                          : "Dán câu/đoạn trích (dùng khi bài chỉ có link)"
                      }
                      className="pill-input flex-1 min-w-[150px] px-3 py-1.5 text-xs bg-white"
                    />
                    <input
                      type="text"
                      value={manualNote}
                      onChange={(e) => setManualNote(e.target.value)}
                      placeholder="Ghi chú ngắn (tuỳ chọn)"
                      className="pill-input flex-1 min-w-[120px] px-3 py-1.5 text-xs bg-white"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        addAnchor(
                          isSpeaking ? "timestamp" : "quote",
                          manualRef,
                          manualNote
                        )
                      }
                      className="btn-mint inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-extrabold cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" /> Gắn
                    </button>
                  </div>
                )}
              </div>

              {/* 3. Việc cần làm ở lần tới */}
              <div>
                <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#c25e00] mb-1">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#fff0db] text-[12px]">
                    3
                  </span>
                  Việc cần làm ở lần tới
                </label>
                <textarea
                  rows={2}
                  value={nextActionGoal}
                  onChange={(e) => {
                    setNextActionGoal(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder={
                    isSpeaking
                      ? "VD: Thu lại đoạn 30–45 giây, thêm một lý do và một kỷ niệm cụ thể."
                      : isRlDocs
                      ? "VD: Làm lại 3 câu sai, gạch chân từ khoá trong câu hỏi trước khi tìm trong bài."
                      : "VD: Viết lại 2–3 câu chỉ ra tính linh hoạt giúp sắp xếp thời gian và duy trì học đều đặn thế nào."
                  }
                  className="pill-input w-full px-3.5 py-2 text-sm leading-relaxed"
                />
              </div>

              {/* Recheck Outcome OR Require Revision Toggle */}
              {isRecheckMode ? (
                <div className="rounded-2xl bg-cyan-50/70 border border-teal-200 p-3.5 space-y-2">
                  <p className="text-xs font-extrabold text-teal-900">
                    Kết quả kiểm tra bản sửa
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRecheckOutcome("improved");
                        setRequireRevision(false);
                        setIsDirty(true);
                      }}
                      className={`rounded-xl px-3.5 py-2 text-xs font-extrabold border transition cursor-pointer ${
                        recheckOutcome === "improved"
                          ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                          : "bg-white text-emerald-800 border-emerald-200 hover:border-emerald-400"
                      }`}
                    >
                      ✓ Đã cải thiện (Hoàn tất)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRecheckOutcome("needs_more_practice");
                        setRequireRevision(true);
                        setIsDirty(true);
                      }}
                      className={`rounded-xl px-3.5 py-2 text-xs font-extrabold border transition cursor-pointer ${
                        recheckOutcome === "needs_more_practice"
                          ? "bg-amber-500 text-white border-amber-500 shadow-xs"
                          : "bg-white text-amber-800 border-amber-200 hover:border-amber-400"
                      }`}
                    >
                      ↻ Cần luyện tiếp (Sửa thêm)
                    </button>
                  </div>
                </div>
              ) : (
                <label className="flex items-center gap-2.5 rounded-2xl bg-[#f7fcfc] border border-[#d8eeee] px-3.5 py-2.5 text-xs font-bold text-[#163242] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requireRevision}
                    onChange={(e) => {
                      setRequireRevision(e.target.checked);
                      setIsDirty(true);
                    }}
                    className="h-4 w-4 accent-[#ff9f38]"
                  />
                  Yêu cầu học sinh nộp bản sửa (bỏ chọn → chuyển thẳng Hoàn tất)
                </label>
              )}

              {/* Progressive Disclosure Pills for Optional Criteria Scores & Private Note */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowScores((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition cursor-pointer ${
                    showScores
                      ? "bg-[#163242] text-white border-[#163242]"
                      : "bg-white text-[#355464] border-[#cde6e8] hover:border-[#2ec4b6]"
                  }`}
                >
                  <Award className="h-3.5 w-3.5" />
                  {isRlDocs
                    ? showScores
                      ? "Ẩn ô điểm"
                      : "+ Nhập số câu đúng"
                    : showScores
                    ? "Ẩn điểm tiêu chí"
                    : "+ Chấm điểm tiêu chí"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrivateNote((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition cursor-pointer ${
                    showPrivateNote
                      ? "bg-[#163242] text-white border-[#163242]"
                      : "bg-white text-[#355464] border-[#cde6e8] hover:border-[#2ec4b6]"
                  }`}
                >
                  <Lock className="h-3.5 w-3.5" />
                  {showPrivateNote ? "Ẩn ghi chú riêng" : "+ Ghi chú riêng GV"}
                </button>
              </div>

              {showScores && isRlDocs && (
                <div className="rounded-2xl bg-[#f7fcfc] border border-[#d8eeee] p-3.5 space-y-2">
                  <p className="text-[12px] font-extrabold text-[#355464]">
                    Điểm (học sinh thấy khi gửi feedback)
                  </p>
                  <div className="flex items-end gap-2">
                    <div className="w-28">
                      <label htmlFor="rl-correct" className="block text-[12px] font-bold text-[#527182] mb-0.5">
                        Số câu đúng
                      </label>
                      <input
                        id="rl-correct"
                        type="number"
                        inputMode="numeric"
                        step="1"
                        min="0"
                        max="500"
                        value={criteriaScores.correct ?? ""}
                        onChange={(e) => {
                          setCriteriaScores((prev) => ({ ...prev, correct: e.target.value }));
                          setIsDirty(true);
                        }}
                        className="pill-input w-full px-2.5 py-1.5 text-sm font-bold bg-white"
                      />
                    </div>
                    <span className="pb-2 text-sm font-extrabold text-[#527182]">/</span>
                    <div className="w-28">
                      <label htmlFor="rl-total" className="block text-[12px] font-bold text-[#527182] mb-0.5">
                        Tổng số câu
                      </label>
                      <input
                        id="rl-total"
                        type="number"
                        inputMode="numeric"
                        step="1"
                        min="1"
                        max="500"
                        value={criteriaScores.total ?? ""}
                        onChange={(e) => {
                          setCriteriaScores((prev) => ({ ...prev, total: e.target.value }));
                          setIsDirty(true);
                        }}
                        className="pill-input w-full px-2.5 py-1.5 text-sm font-bold bg-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              {showScores && !isRlDocs && (
                <div className="rounded-2xl bg-[#f7fcfc] border border-[#d8eeee] p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-extrabold text-[#355464]">
                      Điểm tiêu chí (để trống nếu bài luyện ngắn)
                    </span>
                    <span className="text-[#6b8796]">Không tự suy band</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {criteriaList.map((c) => (
                      <div key={c.key}>
                        <label className="block text-[12px] font-bold text-[#527182] mb-0.5">
                          {c.key}
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="9"
                          placeholder="Trống"
                          value={criteriaScores[c.key] ?? ""}
                          onChange={(e) => {
                            setCriteriaScores((prev) => ({
                              ...prev,
                              [c.key]: e.target.value,
                            }));
                            setIsDirty(true);
                          }}
                          className="pill-input w-full px-2.5 py-1.5 text-xs font-bold bg-white"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {showPrivateNote && (
                <div>
                  <label className="block text-[12px] font-bold text-[#5c7b8c] mb-1">
                    Ghi chú riêng của giáo viên (học sinh KHÔNG thấy)
                  </label>
                  <input
                    type="text"
                    value={privateNote}
                    onChange={(e) => {
                      setPrivateNote(e.target.value);
                      setIsDirty(true);
                    }}
                    placeholder="Ghi chú nội bộ để buổi sau kiểm tra..."
                    className="pill-input w-full px-3.5 py-2 text-xs"
                  />
                </div>
              )}
            </div>

            {/* Sticky Bottom Action Bar */}
            <div className="border-t border-[#dff0f0] bg-[#f8fdfd] px-5 py-3 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => saveFeedback("draft")}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#cde6e8] bg-white px-4 py-2 text-xs font-extrabold text-[#163242] hover:border-[#2ec4b6] transition cursor-pointer"
              >
                <Save className="h-3.5 w-3.5 text-[#2ec4b6]" />
                Lưu nháp
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => saveFeedback("sent")}
                  className="btn-mint inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  {saving ? "Đang gửi..." : "Gửi feedback"}
                </button>

                {nextSibling && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSendAndNext(nextSibling.id)}
                    className="btn-tangerine inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold cursor-pointer"
                  >
                    Gửi &amp; Tiếp theo
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Smooth Unsaved Changes Confirmation Modal (Replaces jarring browser confirm) */}
      {pendingNavTargetId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#163242]/45 p-4 backdrop-blur-xs">
          <div className="card-soft w-full max-w-md p-6 space-y-4">
            <h3 className="text-base font-extrabold text-[#163242]">
              Còn nhận xét chưa lưu
            </h3>
            <p className="text-xs leading-relaxed text-[#527182]">
              Bạn đang có thay đổi chưa lưu cho <strong>{detail.student_name}</strong>.
              Bạn muốn lưu thành bản Nháp trước khi chuyển bài không?
            </p>
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingNavTargetId(null)}
                className="rounded-full border border-[#cde6e8] px-4 py-2 text-xs font-bold text-[#527182] cursor-pointer"
              >
                Ở lại
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pendingNavTargetId;
                  setPendingNavTargetId(null);
                  setIsDirty(false);
                  router.push(`/teacher/grading/${target}`);
                }}
                className="rounded-full border border-red-200 bg-red-50 px-4 py-2 text-xs font-extrabold text-red-700 cursor-pointer"
              >
                Bỏ thay đổi
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = pendingNavTargetId;
                  setPendingNavTargetId(null);
                  const ok = await saveFeedback("draft");
                  if (ok) router.push(`/teacher/grading/${target}`);
                }}
                className="btn-tangerine rounded-full px-5 py-2 text-xs font-extrabold cursor-pointer"
              >
                Lưu nháp &amp; Chuyển
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
