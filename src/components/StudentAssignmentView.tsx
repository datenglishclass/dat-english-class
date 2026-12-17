"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { attachUpload } from "@/lib/upload-client";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Lock,
  Quote,
  Send,
  Target,
  Upload,
} from "lucide-react";
import { AssignmentStatusBadge, SkillBadge, isIeltsTask } from "./StatusBadge";
import { StudentIeltsTask } from "./ReadingListening";
import {
  HighlightedEssay,
  SmoothAudioPlayer,
  type SmoothAudioHandle,
} from "./FeedbackCanvasHelpers";
import { rlScoreOf, type FeedbackAnchor } from "@/lib/types";

interface StudentAssignmentData {
  detail: {
    id: string;
    status: string;
    student_doc_url?: string;
    template_doc_title?: string;
    make_copy_per_student?: number;
    title: string;
    prompt: string;
    skill: "speaking" | "writing" | "reading" | "listening";
    part_or_task: string;
    due_date: string | null;
    class_name: string;
    score?: number | null;
    score_total?: number | null;
    score_band?: string | null;
    scored_at?: string | null;
    ielts_linked?: number;
    ielts_test_id?: string;
  };
  versions: Array<{
    id: string;
    version_number: number;
    content_text: string;
    external_url: string;
    audio_file_id: string | null;
    audio_original_name: string | null;
    submitted_at: string;
  }>;
  feedbacks: Array<{
    id: string;
    status: "sent";
    strengths: string;
    areas_to_improve: string;
    next_action_goal: string;
    anchors: FeedbackAnchor[];
    criteria_scores: Record<string, number | null> | null;
    require_revision: number;
    recheck_outcome: string | null;
    feedback_file_id?: string | null;
    feedback_file_name?: string | null;
    sent_at: string | null;
    teacher_name: string;
  }>;
}

export function StudentAssignmentView({
  studentAssignmentId,
}: {
  studentAssignmentId: string;
}) {
  const audioHandleRef = useRef<SmoothAudioHandle | null>(null);
  const submitSectionRef = useRef<HTMLDivElement | null>(null);

  const [data, setData] = useState<StudentAssignmentData | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showPrompt, setShowPrompt] = useState(true);

  const [contentText, setContentText] = useState("");
  const [externalUrl, setExternalUrl] = useState("");
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [copiedFromOriginal, setCopiedFromOriginal] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/student-assignments/${studentAssignmentId}`, {
      cache: "no-store",
    });
    if (res.status === 403 || res.status === 401) {
      setForbidden(true);
      setLoading(false);
      return;
    }
    if (res.ok) {
      const json = (await res.json()) as StudentAssignmentData;
      setData(json);
      // On mobile/revision view, collapse prompt automatically if teacher already sent feedback
      setShowPrompt(json.feedbacks.length === 0);
      if (json.detail.student_doc_url) {
        setExternalUrl((prev) => prev || json.detail.student_doc_url || "");
      }
    }
    setLoading(false);
  }, [studentAssignmentId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const allSentAnchors = useMemo(
    () => data?.feedbacks.flatMap((f) => f.anchors) ?? [],
    [data]
  );

  function seekAudio(ts: string) {
    audioHandleRef.current?.seekToTimestamp(ts);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setMessage("");

    let res: Response;
    if (audioFile) {
      const fd = new FormData();
      fd.append("contentText", contentText);
      fd.append("externalUrl", externalUrl);
      try {
        await attachUpload(fd, "audioFile", audioFile, studentAssignmentId, "submission");
      } catch (err) {
        setSubmitting(false);
        setMessage(err instanceof Error ? err.message : "Không thể tải file ghi âm.");
        return;
      }
      res = await fetch(
        `/api/student-assignments/${studentAssignmentId}/submissions`,
        {
          method: "POST",
          body: fd,
        }
      );
    } else {
      res = await fetch(
        `/api/student-assignments/${studentAssignmentId}/submissions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contentText, externalUrl }),
        }
      );
    }

    const json = await res.json();
    setSubmitting(false);
    if (!res.ok) {
      setMessage(json.error || "Không thể nộp bài.");
      return;
    }

    setContentText("");
    setExternalUrl("");
    setAudioFile(null);
    setCopiedFromOriginal(false);
    setMessage(
      json.versionNumber > 1
        ? `Đã nộp Bản sửa V${json.versionNumber}! Bài đã chuyển sang trạng thái Chờ kiểm tra lại.`
        : "Đã nộp bài thành công! Giáo viên sẽ sớm gửi feedback cho em."
    );
    await loadData();
  }

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto space-y-4">
        <div className="h-32 rounded-3xl bg-white/70 animate-pulse" />
        <div className="h-64 rounded-3xl bg-white/70 animate-pulse" />
      </div>
    );
  }

  if (forbidden || !data) {
    return (
      <div className="max-w-lg mx-auto card-soft p-8 text-center space-y-3">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
          <Lock className="h-6 w-6" />
        </span>
        <h1 className="text-lg font-extrabold text-[#163242]">
          Không mở được bài này
        </h1>
        <p className="text-xs text-[#527182]">
          Thầy cô có thể đã xóa bài tập này, hoặc đây không phải bài của em.
        </p>
        <Link
          href="/student"
          className="btn-mint inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-extrabold"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Về trang của em
        </Link>
      </div>
    );
  }

  const { detail, versions, feedbacks } = data;
  const isSpeaking = detail.skill === "speaking";
  // Reading/Listening handed in like Writing: answers typed here or in the Docs copy
  const isRlDocs = detail.skill === "reading" || detail.skill === "listening";
  const isRevisionNext = versions.length >= 1;
  const latestVersion =
    versions.length > 0 ? versions[versions.length - 1] : null;
  const latestFeedback =
    feedbacks.length > 0 ? feedbacks[feedbacks.length - 1] : null;

  if (isIeltsTask(detail)) {
    return (
      <div className="max-w-3xl mx-auto space-y-4 pb-10">
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/student"
            className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#cde6e8] px-3.5 py-1.5 text-xs font-extrabold text-[#163242] hover:border-[#2ec4b6] transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Quay lại danh sách bài
          </Link>
          <AssignmentStatusBadge status={detail.status} />
        </div>
        <div className="card-soft p-5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SkillBadge skill={detail.skill} partOrTask={detail.part_or_task} />
            <span className="text-xs font-semibold text-[#5c7b8c]">
              {detail.class_name}
              {detail.due_date ? ` · Hạn: ${detail.due_date}` : ""}
            </span>
          </div>
          <h1 className="text-lg sm:text-xl font-extrabold text-[#163242]">{detail.title}</h1>
          {detail.prompt && (
            <p className="whitespace-pre-line text-sm leading-relaxed text-[#355464]">
              <b className="text-[#163242]">Thầy cô dặn: </b>
              {detail.prompt}
            </p>
          )}
        </div>
        <StudentIeltsTask
          saId={detail.id}
          status={detail.status}
          linked={Boolean(detail.ielts_linked)}
          score={detail.score ?? null}
          scoreTotal={detail.score_total ?? null}
          scoreBand={detail.score_band ?? null}
          scoredAt={detail.scored_at ?? null}
          skill={detail.skill}
          onRefresh={loadData}
        />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-4 pb-10">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/student"
          className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#cde6e8] px-3.5 py-1.5 text-xs font-extrabold text-[#163242] hover:border-[#2ec4b6] transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Quay lại danh sách bài
        </Link>
        <AssignmentStatusBadge status={detail.status} />
      </div>

      {/* Header + Collapsible Prompt Card */}
      <div className="card-soft overflow-hidden">
        <div className="p-5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SkillBadge skill={detail.skill} partOrTask={detail.part_or_task} />
            <span className="text-xs font-semibold text-[#5c7b8c]">
              {detail.class_name}
              {detail.due_date ? ` · Hạn: ${detail.due_date}` : ""}
            </span>
          </div>
          <h1 className="text-lg sm:text-xl font-extrabold text-[#163242]">
            {detail.title}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setShowPrompt((v) => !v)}
          className="w-full flex items-center justify-between gap-2 border-t border-[#e5f3f3] bg-[#f4fbfb] px-5 py-2.5 text-xs font-bold text-[#0f766e] hover:bg-[#eaf7f7] transition cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5" />
            {showPrompt ? "Thu gọn đề bài" : "Xem đề bài chi tiết"}
          </span>
          {showPrompt ? (
            <ChevronUp className="h-4 w-4" />
          ) : (
            <ChevronDown className="h-4 w-4" />
          )}
        </button>

        {showPrompt && (
          <div className="border-t border-[#e5f3f3] bg-[#fafefe] px-5 py-4 whitespace-pre-line text-sm leading-relaxed text-[#163242]">
            {detail.prompt}
          </div>
        )}
      </div>

      {/* Google Classroom-style Personal Google Docs Copy Card for Student */}
      {detail.student_doc_url && (
        <div className="card-soft p-4 sm:p-5 border-2 border-[#b8d8ff] bg-[#f4f9ff] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#1a73e8] text-white font-extrabold text-xs shadow-xs">
                DOC
              </span>
              <div className="min-w-0">
                <p className="text-[12px] font-extrabold uppercase tracking-wider text-[#1a73e8]">
                  {detail.make_copy_per_student
                    ? "Bản sao Google Docs riêng của em"
                    : "Tài liệu Google Docs từ giáo viên"}
                </p>
                <p className="truncate text-sm font-extrabold text-[#163242]">
                  {detail.template_doc_title || detail.title}
                </p>
              </div>
            </div>
            <a
              href={detail.student_doc_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1a73e8] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#155db8] transition shrink-0"
            >
              Mở Google Docs để làm bài
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
          <p className="text-xs text-[#355464]">
            Làm bài trực tiếp trên bản sao Google Docs của em, sau đó dán link
            bài đã làm (nếu có link mới) ở khung bên dưới rồi bấm{" "}
            <strong>Nộp bài</strong> để giáo viên nhận và chấm.
          </p>
        </div>
      )}

      {/* Highlighted Action Goal Banner when revision is requested */}
      {detail.status === "revision_requested" &&
        latestFeedback?.next_action_goal && (
          <div className="rounded-3xl bg-[#fff7ec] border-2 border-[#ffbe76] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#ff9f38] text-white">
                <Target className="h-5 w-5" />
              </span>
              <div className="space-y-0.5">
                <p className="text-[12px] font-extrabold uppercase tracking-wider text-[#c25e00]">
                  Việc em cần sửa lần này
                </p>
                <p className="text-sm font-extrabold text-[#163242] leading-snug">
                  {latestFeedback.next_action_goal}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                submitSectionRef.current?.scrollIntoView({ behavior: "smooth" })
              }
              className="btn-tangerine shrink-0 rounded-full px-4 py-2 text-xs font-extrabold cursor-pointer"
            >
              Nộp bản sửa ngay
            </button>
          </div>
        )}

      {/* Teacher Feedback Cards (ONLY sent feedback, zero drafts/private notes) */}
      {feedbacks.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#0f766e] px-1">
            Nhận xét từ giáo viên
          </h2>
          {feedbacks.map((fb) => (
            <div
              key={fb.id}
              className="card-soft p-5 border-2 border-[#38c6bd]/45 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#0f766e]">
                  {fb.teacher_name} · {fb.sent_at?.slice(0, 10)}
                </span>
                {fb.recheck_outcome && (
                  <span
                    className={`rounded-full px-3 py-0.5 text-xs font-extrabold ${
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
                <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200/80 p-3.5 text-xs leading-relaxed">
                  <p className="font-extrabold text-emerald-800 mb-1">
                    1. Điểm làm tốt
                  </p>
                  <p className="text-[#163242]">{fb.strengths}</p>
                </div>
              )}

              {fb.areas_to_improve && (
                <div className="rounded-2xl bg-orange-50/70 border border-orange-200/80 p-3.5 text-xs leading-relaxed space-y-2">
                  <p className="font-extrabold text-orange-800">
                    2. Chỗ cần sửa
                  </p>
                  <p className="text-[#163242]">{fb.areas_to_improve}</p>
                  {fb.anchors.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {fb.anchors.map((a, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() =>
                            a.type === "timestamp" ? seekAudio(a.ref) : undefined
                          }
                          className="inline-flex items-center gap-1 rounded-full bg-white border border-orange-200 px-3 py-1 text-[12px] font-extrabold text-[#163242] hover:border-[#ff9f38] transition cursor-pointer"
                        >
                          {a.type === "timestamp" ? (
                            <>
                              <Clock className="h-3 w-3 text-[#ff9f38]" />
                              Nghe mốc {a.ref}
                            </>
                          ) : (
                            <>
                              <Quote className="h-3 w-3 text-[#2ec4b6]" />
                              <span className="max-w-[240px] truncate">
                                {a.ref}
                              </span>
                            </>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {fb.next_action_goal && (
                <div className="rounded-2xl bg-[#fff7ec] border border-[#ffd8ad] p-3.5 text-xs leading-relaxed">
                  <p className="font-extrabold text-[#c25e00] mb-1">
                    3. Việc cần làm ở lần tới
                  </p>
                  <p className="font-bold text-[#163242]">
                    {fb.next_action_goal}
                  </p>
                </div>
              )}

              {fb.feedback_file_id && (
                <div className="rounded-2xl border-2 border-[#b8d8ff] bg-[#f4f9ff] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1a73e8] text-white font-extrabold text-[12px]">
                      DOCX
                    </span>
                    <div className="min-w-0">
                      <p className="text-[12px] font-extrabold uppercase tracking-wider text-[#1a73e8]">
                        File sửa bài chi tiết từ giáo viên
                      </p>
                      <p className="truncate text-xs font-extrabold text-[#163242]">
                        {fb.feedback_file_name || "Bai-sua-Writing.docx"}
                      </p>
                    </div>
                  </div>
                  <a
                    href={`/api/files/${fb.feedback_file_id}?download=1`}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1a73e8] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#155db8] transition shrink-0"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Tải file Word/Doc
                  </a>
                </div>
              )}

              {rlScoreOf(fb.criteria_scores) ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  <span className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-1 text-sm font-extrabold text-emerald-700">
                    {rlScoreOf(fb.criteria_scores)!.correct}/{rlScoreOf(fb.criteria_scores)!.total} câu đúng
                  </span>
                </div>
              ) : fb.criteria_scores && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {Object.entries(fb.criteria_scores)
                    .filter(([, val]) => val !== null && val !== undefined)
                    .map(([k, val]) => (
                      <span
                        key={k}
                        className="rounded-xl bg-[#eef9f9] border border-[#cdeaea] px-3 py-1 text-xs font-extrabold text-[#163242]"
                      >
                        {k}: {val}
                      </span>
                    ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Student's Submitted Versions with Smooth Audio Player & Highlighted Essay */}
      {versions.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#355464] px-1">
            Các bản em đã nộp ({versions.length})
          </h2>
          {versions.map((v, idx) => (
            <div key={v.id} className="card-soft p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="rounded-full bg-[#163242] px-3 py-0.5 font-extrabold text-white">
                  {v.version_number === 1
                    ? "Bài gốc (V1)"
                    : `Bản sửa V${v.version_number}`}
                </span>
                <span className="text-[#5c7b8c]">
                  Nộp ngày {v.submitted_at.slice(0, 10)}
                </span>
              </div>

              {v.audio_file_id && (
                <SmoothAudioPlayer
                  ref={idx === versions.length - 1 ? audioHandleRef : undefined}
                  src={`/api/files/${v.audio_file_id}`}
                  fileName={v.audio_original_name}
                  anchors={allSentAnchors}
                />
              )}

              {v.external_url && (
                <a
                  href={v.external_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0f766e] hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Mở link đã gửi
                </a>
              )}

              {v.content_text &&
                (isSpeaking ? (
                  <p className="whitespace-pre-line text-sm leading-relaxed text-[#355464]">
                    {v.content_text}
                  </p>
                ) : (
                  <HighlightedEssay
                    text={v.content_text}
                    anchors={allSentAnchors}
                  />
                ))}
            </div>
          ))}
        </div>
      )}

      {/* Submit / Revise Form */}
      <div ref={submitSectionRef} className="card-soft p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-[#163242]">
            {isRevisionNext
              ? `Nộp bản sửa (V${versions.length + 1})`
              : "Nộp bài làm"}
          </h2>

          {!isSpeaking && latestVersion?.content_text && (
            <button
              type="button"
              onClick={() => {
                setContentText(latestVersion.content_text);
                setCopiedFromOriginal(true);
                setTimeout(() => setCopiedFromOriginal(false), 2000);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#eef9f9] border border-[#cdeaea] px-3.5 py-1.5 text-xs font-extrabold text-[#0f766e] hover:border-[#2ec4b6] transition cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
              {copiedFromOriginal
                ? "Đã chép bài trước vào khung!"
                : "Chép bài trước để sửa nhanh"}
            </button>
          )}
        </div>

        {message && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-bold text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {message}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {isSpeaking ? (
            <>
              <div>
                <label className="block text-xs font-bold text-[#355464] mb-1.5">
                  Tải file ghi âm (lưu riêng tư, chỉ em và giáo viên nghe được)
                </label>
                <label className="flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#a6dedd] bg-[#f4fbfb] p-4 text-xs font-extrabold text-[#0f766e] hover:bg-[#e8f7f7] transition cursor-pointer">
                  <Upload className="h-4 w-4" />
                  {audioFile
                    ? `Đã chọn: ${audioFile.name}`
                    : "Chọn file ghi âm (.mp3, .wav, .m4a, .webm)"}
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={(e) => setAudioFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#355464] mb-1">
                  Hoặc dán link ghi âm (Google Drive, Vocaroo...)
                </label>
                <input
                  type="url"
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                  placeholder="https://..."
                  className="pill-input w-full px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#355464] mb-1">
                  Ghi chú cho giáo viên (tuỳ chọn)
                </label>
                <textarea
                  rows={2}
                  value={contentText}
                  onChange={(e) => setContentText(e.target.value)}
                  placeholder="VD: Em đã thu lại đoạn 30-45s và bổ sung kỷ niệm ở cuối..."
                  className="pill-input w-full px-3.5 py-2.5 text-sm"
                />
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="block text-xs font-bold text-[#355464] mb-1">
                  {isRlDocs
                    ? "Đáp án của em (gõ ở đây, hoặc chỉ cần nộp link Google Docs bên dưới)"
                    : "Nội dung bài viết (dán trực tiếp để giáo viên tô sáng & nhận xét)"}
                </label>
                <textarea
                  rows={8}
                  value={contentText}
                  onChange={(e) => setContentText(e.target.value)}
                  placeholder={
                    isRlDocs
                      ? "VD: 1. TRUE  2. FALSE  3. NOT GIVEN  4. C ..."
                      : "Dán bài viết Writing Task 1 / Task 2 của em tại đây..."
                  }
                  className="pill-input w-full px-3.5 py-2.5 text-sm leading-relaxed"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#355464] mb-1">
                  Hoặc gửi link Google Docs (không bắt buộc)
                </label>
                <input
                  type="url"
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                  placeholder="https://docs.google.com/document/d/..."
                  className="pill-input w-full px-3.5 py-2.5 text-sm"
                />
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="btn-tangerine w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full px-7 py-3 text-sm font-extrabold cursor-pointer"
          >
            <Send className="h-4 w-4" />
            {submitting
              ? "Đang gửi..."
              : isRevisionNext
              ? "Gửi bản sửa cho giáo viên"
              : "Nộp bài ngay"}
          </button>
        </form>
      </div>
    </div>
  );
}
