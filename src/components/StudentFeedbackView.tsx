"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  MessageSquareHeart,
  Sparkles,
  Target,
  ThumbsUp,
  Wrench,
} from "lucide-react";
import { AssignmentStatusBadge, SkillBadge } from "./StatusBadge";

interface FeedbackAnchor {
  label?: string;
  note?: string;
  seconds?: number;
}

interface StudentFeedbackItem {
  feedback_id: string;
  student_assignment_id: string;
  strengths: string;
  areas_to_improve: string;
  next_action_goal: string;
  anchors: FeedbackAnchor[];
  require_revision: number;
  recheck_outcome: string | null;
  feedback_file_id: string | null;
  feedback_file_name: string | null;
  sent_at: string | null;
  assignment_status: string;
  assignment_title: string;
  skill: "speaking" | "writing";
  part_or_task: string;
  class_name: string;
  teacher_name: string;
}

function formatDateVi(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function StudentFeedbackView() {
  const [feedbacks, setFeedbacks] = useState<StudentFeedbackItem[]>([]);
  const [studentName, setStudentName] = useState("");
  const [loading, setLoading] = useState(true);
  const [skillFilter, setSkillFilter] = useState<"all" | "speaking" | "writing">("all");

  useEffect(() => {
    fetch("/api/student/feedback", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json) {
          setFeedbacks(json.feedbacks || []);
          setStudentName(json.student?.name || "");
        }
        setLoading(false);
      });
  }, []);

  const filtered = useMemo(() => {
    if (skillFilter === "all") return feedbacks;
    return feedbacks.filter((f) => f.skill === skillFilter);
  }, [feedbacks, skillFilter]);

  const wordFileCount = useMemo(
    () => feedbacks.filter((f) => Boolean(f.feedback_file_id)).length,
    [feedbacks]
  );

  const needsRevisionCount = useMemo(
    () =>
      feedbacks.filter((f) => f.assignment_status === "revision_requested")
        .length,
    [feedbacks]
  );

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto space-y-4">
        <div className="h-32 rounded-3xl bg-white/70 animate-pulse" />
        <div className="h-52 rounded-3xl bg-white/70 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Dedicated Feedback Page Hero */}
      <div className="hero-aqua-gradient rounded-3xl p-5 sm:p-7 text-white shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-white/90 flex items-center gap-1.5">
            <MessageSquareHeart className="h-3.5 w-3.5" />
            Góc Feedback riêng tư · {studentName}
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-1">
            Nhận xét &amp; Sửa bài từ giáo viên
          </h1>
          <p className="text-sm text-white/90 font-medium mt-1">
            Tổng hợp toàn bộ góp ý Speaking (mốc thời gian) và Writing (file Word chấm bài) của riêng bạn.
          </p>
        </div>

        <Link
          href="/student"
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-xs font-extrabold text-[#10243f] shadow-md hover:bg-[#f4f8ff] transition self-start sm:self-auto shrink-0"
        >
          Về trang Bài tập
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Summary & Skill Filter Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: `Tất cả (${feedbacks.length})` },
              {
                id: "speaking",
                label: `Speaking (${feedbacks.filter((f) => f.skill === "speaking").length})`,
              },
              {
                id: "writing",
                label: `Writing (${feedbacks.filter((f) => f.skill === "writing").length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSkillFilter(tab.id)}
              className={`rounded-full px-4 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                skillFilter === tab.id
                  ? "bg-[#10243f] text-white shadow-xs"
                  : "bg-white border border-[#dce8f8] text-[#4b6584] hover:border-[#256fe5]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          {needsRevisionCount > 0 && (
            <span className="rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-amber-800">
              {needsRevisionCount} bài cần nộp bản sửa
            </span>
          )}
          {wordFileCount > 0 && (
            <span className="rounded-full bg-[#eef5ff] border border-[#cfe0f4] px-3 py-1 text-[#1d5ec9]">
              {wordFileCount} file Word chấm bài
            </span>
          )}
        </div>
      </div>

      {/* Feedback Cards */}
      {filtered.length === 0 ? (
        <div className="card-soft p-10 text-center space-y-2.5">
          <MessageSquareHeart className="mx-auto h-10 w-10 text-[#3b8af0]" />
          <p className="text-base font-extrabold text-[#10243f]">
            Chưa có feedback nào ở mục này.
          </p>
          <p className="text-xs text-[#5c7494]">
            Khi giáo viên gửi nhận xét hoặc file Word sửa bài, nội dung sẽ xuất hiện ngay tại đây.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((fb) => (
            <article
              key={fb.feedback_id}
              className="card-soft p-5 sm:p-6 space-y-4 bg-white"
            >
              {/* Top Meta Row */}
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <SkillBadge skill={fb.skill} partOrTask={fb.part_or_task} />
                    <AssignmentStatusBadge status={fb.assignment_status} />
                    {fb.recheck_outcome === "improved" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" /> Đã cải thiện
                      </span>
                    )}
                  </div>
                  <h2 className="text-base sm:text-lg font-extrabold text-[#10243f]">
                    {fb.assignment_title}
                  </h2>
                  <p className="text-xs font-medium text-[#5c7494]">
                    {fb.class_name} · GV: {fb.teacher_name}
                    {fb.sent_at ? ` · Gửi ngày ${formatDateVi(fb.sent_at)}` : ""}
                  </p>
                </div>

                <Link
                  href={`/student/assignments/${fb.student_assignment_id}`}
                  className="btn-mint inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold shrink-0"
                >
                  {fb.assignment_status === "revision_requested"
                    ? "Mở bài & Nộp bản sửa"
                    : "Xem bài làm"}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {/* Next Action Goal Highlight */}
              {fb.next_action_goal && (
                <div className="rounded-2xl border border-amber-200/90 bg-amber-50/55 p-3.5 flex items-start gap-2.5">
                  <Target className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                  <div className="text-xs leading-relaxed text-[#10243f]">
                    <span className="font-extrabold text-amber-800 uppercase tracking-wide text-[11px] block">
                      Mục tiêu cải thiện lần tới
                    </span>
                    <p className="font-semibold mt-0.5">{fb.next_action_goal}</p>
                  </div>
                </div>
              )}

              {/* Strengths & Areas to Improve */}
              {(fb.strengths || fb.areas_to_improve) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {fb.strengths && (
                    <div className="rounded-2xl border border-emerald-200/75 bg-emerald-50/40 p-3.5 space-y-1">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                        <ThumbsUp className="h-3.5 w-3.5" /> Điểm làm tốt
                      </p>
                      <p className="text-xs text-[#1d3557] leading-relaxed whitespace-pre-line">
                        {fb.strengths}
                      </p>
                    </div>
                  )}
                  {fb.areas_to_improve && (
                    <div className="rounded-2xl border border-blue-200/75 bg-[#f4f8ff] p-3.5 space-y-1">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#1d5ec9] flex items-center gap-1.5">
                        <Wrench className="h-3.5 w-3.5" /> Điểm cần chỉnh
                      </p>
                      <p className="text-xs text-[#1d3557] leading-relaxed whitespace-pre-line">
                        {fb.areas_to_improve}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Timestamp / Quote Anchors */}
              {fb.anchors.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#5c7494] flex items-center gap-1">
                    <Sparkles className="h-3.5 w-3.5 text-[#f5a623]" />
                    Điểm ghim chi tiết ({fb.anchors.length})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {fb.anchors.map((a, idx) => (
                      <Link
                        key={`${fb.feedback_id}-a-${idx}`}
                        href={`/student/assignments/${fb.student_assignment_id}`}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#f7faff] border border-[#dce8f8] px-3 py-1.5 text-xs font-semibold text-[#10243f] hover:border-[#256fe5] transition"
                      >
                        <Clock className="h-3.5 w-3.5 text-[#256fe5]" />
                        {a.label && (
                          <span className="font-extrabold text-[#256fe5]">
                            {a.label}
                          </span>
                        )}
                        {a.note && (
                          <span className="text-[#4b6584] line-clamp-1">
                            {a.note}
                          </span>
                        )}
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Attached Word Feedback File (.docx) */}
              {fb.feedback_file_id && (
                <div className="rounded-2xl border border-[#cfe2ff] bg-[#eef5ff]/75 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#256fe5] shadow-xs">
                      <FileText className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#256fe5]">
                        File Word sửa bài từ giáo viên
                      </p>
                      <p className="text-xs font-bold text-[#10243f] truncate">
                        {fb.feedback_file_name || "File-sua-bai.docx"}
                      </p>
                    </div>
                  </div>
                  <a
                    href={`/api/files/${fb.feedback_file_id}`}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#10243f] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#1d3d6a] transition"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Tải file Word
                  </a>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
