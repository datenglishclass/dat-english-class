"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Quote,
  Target,
} from "lucide-react";
import { AssignmentStatusBadge, SkillBadge, scoreText } from "./StatusBadge";
import { DangerZone } from "./DangerZone";
import { askConfirm } from "./ConfirmDialog";
import type { FeedbackAnchor } from "@/lib/types";

interface ProfileHistoryItem {
  student_assignment_id: string;
  status: string;
  title: string;
  prompt: string;
  skill: "speaking" | "writing";
  part_or_task: string;
  created_at: string;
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
    status: "draft" | "sent";
    strengths: string;
    areas_to_improve: string;
    next_action_goal: string;
    anchors: FeedbackAnchor[];
    criteria_scores: Record<string, number | null> | null;
    recheck_outcome: string | null;
    sent_at: string | null;
  }>;
}

interface SkillTabData {
  currentGoal: {
    goal: string;
    assignmentTitle: string;
    sentAt: string;
    studentAssignmentId: string;
    recheckOutcome: string | null;
  } | null;
  history: ProfileHistoryItem[];
}

interface ProfileResponse {
  classInfo: { id: string; name: string; target_band: string | null };
  student: {
    id: string;
    name: string;
    email: string;
    avatar_color: string;
    target_band: string | null;
  };
  speaking: SkillTabData;
  writing: SkillTabData;
  readingListening?: Array<{
    student_assignment_id: string;
    status: string;
    title: string;
    skill: string;
    part_or_task: string;
    due_date: string | null;
    score: number | null;
    score_total: number | null;
    score_band: string | null;
    scored_at: string | null;
    ielts_test_id?: string;
  }>;
}

export function StudentProfileView({
  classId,
  studentId,
}: {
  classId: string;
  studentId: string;
}) {
  const [data, setData] = useState<ProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"speaking" | "writing">("speaking");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/classes/${classId}/students/${studentId}`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        setData(json);
        if (json?.speaking?.history?.[0]) {
          setExpandedId(json.speaking.history[0].student_assignment_id);
        }
        setLoading(false);
      });
  }, [classId, studentId]);

  if (loading || !data) {
    return <div className="card-soft p-8 animate-pulse h-64 bg-white/70" />;
  }

  const activeData = tab === "speaking" ? data.speaking : data.writing;

  return (
    <div className="space-y-6">
      <div className="hero-aqua-gradient rounded-3xl p-6 text-white shadow-lg">
        <Link
          href={`/teacher/classes/${classId}`}
          className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-bold text-white hover:bg-white/30"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Quay lại {data.classInfo.name}
        </Link>

        <div className="mt-4 flex flex-wrap items-center gap-4">
          <span
            className="flex h-14 w-14 items-center justify-center rounded-full text-xl font-extrabold text-white shadow-md border-2 border-white/70"
            style={{ backgroundColor: data.student.avatar_color }}
          >
            {data.student.name.slice(0, 1).toUpperCase()}
          </span>
          <div>
            <h1 className="text-2xl font-extrabold">{data.student.name}</h1>
            <p className="text-sm text-white/90 font-medium">
              {data.student.email}
              {data.student.target_band && ` · Band mục tiêu ${data.student.target_band}`}
            </p>
          </div>
          <ResetPasswordButton classId={classId} studentId={studentId} />
        </div>
      </div>

      {(data.readingListening?.length ?? 0) > 0 && (
        <section className="card-soft p-5 space-y-3" aria-labelledby="prof-rl-h">
          <h2 id="prof-rl-h" className="text-base font-extrabold text-[#163242]">
            Reading / Listening ({data.readingListening!.length})
          </h2>
          <ul className="divide-y divide-[#eef7f7]">
            {data.readingListening!.map((r) => (
              <li key={r.student_assignment_id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span className="min-w-0">
                  {r.ielts_test_id ? (
                    <span className="block text-sm font-bold text-[#163242]">{r.title}</span>
                  ) : (
                    // Handed in on Google Docs: open it to mark
                    <Link
                      href={`/teacher/grading/${r.student_assignment_id}`}
                      className="block text-sm font-bold text-[#163242] hover:text-[#0f766e] hover:underline"
                    >
                      {r.title}
                    </Link>
                  )}
                  <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#6b8796]">
                    <SkillBadge skill={r.skill} partOrTask={r.part_or_task} />
                    {r.ielts_test_id ? null : <span>Google Docs</span>}
                    {r.due_date && <span>Hạn: {r.due_date}</span>}
                    {r.scored_at && (
                      <span>
                        {r.ielts_test_id ? "Nộp" : "Chấm"} {new Date(r.scored_at).toLocaleDateString("vi-VN")}
                      </span>
                    )}
                  </span>
                </span>
                {scoreText(r) ? (
                  <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-extrabold text-emerald-700">
                    {scoreText(r)}
                  </span>
                ) : (
                  <AssignmentStatusBadge status={r.status} />
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Speaking / Writing Tabs */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => {
            setTab("speaking");
            setExpandedId(
              data.speaking.history[0]?.student_assignment_id ?? null
            );
          }}
          className={`rounded-full px-6 py-2.5 text-sm font-extrabold transition cursor-pointer ${
            tab === "speaking"
              ? "bg-[#163242] text-white shadow-sm"
              : "bg-white text-[#4c6b7c] border border-[#d4ecec]"
          }`}
        >
          Speaking ({data.speaking.history.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setTab("writing");
            setExpandedId(
              data.writing.history[0]?.student_assignment_id ?? null
            );
          }}
          className={`rounded-full px-6 py-2.5 text-sm font-extrabold transition cursor-pointer ${
            tab === "writing"
              ? "bg-[#163242] text-white shadow-sm"
              : "bg-white text-[#4c6b7c] border border-[#d4ecec]"
          }`}
        >
          Writing ({data.writing.history.length})
        </button>
      </div>

      {/* Current Goal at the top of the tab */}
      <div className="rounded-3xl bg-[#fff7ec] border-2 border-[#ffd8ad] p-5 flex items-start gap-3.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#ff9f38] text-white shadow-sm">
          <Target className="h-5 w-5" />
        </span>
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#c25e00]">
            Mục tiêu đang luyện · {tab === "speaking" ? "Speaking" : "Writing"}
          </p>
          {activeData.currentGoal ? (
            <>
              <p className="mt-1 text-base font-extrabold text-[#163242]">
                {activeData.currentGoal.goal}
              </p>
              <p className="mt-1 text-xs text-[#7c5c3b]">
                Từ bài: {activeData.currentGoal.assignmentTitle} ·{" "}
                {activeData.currentGoal.sentAt.slice(0, 10)}
              </p>
            </>
          ) : (
            <p className="mt-1 text-sm text-[#7c5c3b]">
              Chưa có mục tiêu nào được gửi cho kỹ năng này.
            </p>
          )}
        </div>
      </div>

      {/* Chronological History */}
      <div className="space-y-3">
        {activeData.history.length === 0 ? (
          <div className="card-soft p-8 text-center text-sm text-[#527182]">
            Chưa có bài tập {tab === "speaking" ? "Speaking" : "Writing"} nào.
          </div>
        ) : (
          activeData.history.map((item) => {
            const isOpen = expandedId === item.student_assignment_id;
            return (
              <div key={item.student_assignment_id} className="card-soft p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedId(isOpen ? null : item.student_assignment_id)
                    }
                    className="flex-1 text-left flex flex-wrap items-center gap-2.5 cursor-pointer"
                  >
                    <SkillBadge
                      skill={item.skill}
                      partOrTask={item.part_or_task}
                    />
                    <span className="font-extrabold text-[#163242]">
                      {item.title}
                    </span>
                    <AssignmentStatusBadge status={item.status} />
                  </button>
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/teacher/grading/${item.student_assignment_id}`}
                      className="btn-mint rounded-full px-3.5 py-1.5 text-xs font-extrabold"
                    >
                      Mở trang chấm
                    </Link>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedId(isOpen ? null : item.student_assignment_id)
                      }
                      className="rounded-full p-1.5 text-[#527182] hover:bg-[#eef9f9] cursor-pointer"
                    >
                      {isOpen ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="mt-4 pt-4 border-t border-[#e5f3f3] space-y-4 text-xs">
                    <div className="rounded-2xl bg-[#f4fbfb] border border-[#d8eeee] p-3.5">
                      <p className="font-extrabold text-[#355464] mb-1">Đề bài</p>
                      <p className="whitespace-pre-line text-[#163242]">
                        {item.prompt}
                      </p>
                    </div>

                    {/* Versions */}
                    <div className="space-y-2">
                      <p className="font-extrabold text-[#355464]">
                        Các phiên bản bài làm ({item.versions.length})
                      </p>
                      {item.versions.length === 0 ? (
                        <p className="text-[#6b8796]">Chưa có bài nộp.</p>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {item.versions.map((v) => (
                            <div
                              key={v.id}
                              className="rounded-2xl border border-[#d8eeee] bg-white p-3.5 space-y-2"
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-extrabold text-[#0f766e]">
                                  {v.version_number === 1
                                    ? "Bài gốc (V1)"
                                    : `Bản sửa V${v.version_number}`}
                                </span>
                                <span className="text-[#6b8796]">
                                  {v.submitted_at.slice(0, 10)}
                                </span>
                              </div>
                              {v.audio_file_id && (
                                <audio
                                  controls
                                  src={`/api/files/${v.audio_file_id}`}
                                  className="w-full h-9"
                                />
                              )}
                              {v.content_text && (
                                <p className="whitespace-pre-line text-[#163242] leading-relaxed">
                                  {v.content_text}
                                </p>
                              )}
                              {v.external_url && (
                                <a
                                  href={v.external_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 font-bold text-[#0f766e] hover:underline"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" /> Mở link
                                </a>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Feedbacks */}
                    <div className="space-y-2">
                      <p className="font-extrabold text-[#355464]">
                        Lịch sử Feedback ({item.feedbacks.length})
                      </p>
                      {item.feedbacks.length === 0 ? (
                        <p className="text-[#6b8796]">Chưa có feedback.</p>
                      ) : (
                        item.feedbacks.map((fb) => (
                          <div
                            key={fb.id}
                            className="rounded-2xl border border-[#d8eeee] bg-[#f9fdfd] p-3.5 space-y-1.5"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[12px] font-extrabold ${
                                  fb.status === "sent"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-slate-200 text-slate-700"
                                }`}
                              >
                                {fb.status === "sent" ? "Đã gửi" : "Nháp (chỉ GV thấy)"}
                              </span>
                              {fb.recheck_outcome && (
                                <span className="rounded-full bg-cyan-100 px-2 py-0.5 text-[12px] font-extrabold text-teal-800">
                                  {fb.recheck_outcome === "improved"
                                    ? "Đã cải thiện"
                                    : "Cần luyện tiếp"}
                                </span>
                              )}
                            </div>
                            {fb.strengths && (
                              <p>
                                <strong>Điểm làm tốt:</strong> {fb.strengths}
                              </p>
                            )}
                            {fb.areas_to_improve && (
                              <p>
                                <strong>Chỗ cần sửa:</strong> {fb.areas_to_improve}
                              </p>
                            )}
                            {fb.anchors.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {fb.anchors.map((a, i) => (
                                  <span
                                    key={i}
                                    className="inline-flex items-center gap-1 rounded-lg bg-white border border-[#cde6e8] px-2 py-0.5 text-[12px] font-semibold"
                                  >
                                    {a.type === "timestamp" ? (
                                      <Clock className="h-3 w-3 text-[#ff9f38]" />
                                    ) : (
                                      <Quote className="h-3 w-3 text-[#2ec4b6]" />
                                    )}
                                    {a.ref}
                                  </span>
                                ))}
                              </div>
                            )}
                            {fb.next_action_goal && (
                              <p className="rounded-xl bg-[#fff8ef] border border-[#ffe1be] p-2 font-semibold text-[#163242]">
                                <strong>Việc cần làm:</strong> {fb.next_action_goal}
                              </p>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <DangerZone
        title="Xóa học sinh khỏi lớp"
        description="Bài nộp, feedback và file của em trong lớp này sẽ bị xóa. Nếu em không học lớp nào khác, tài khoản cũng bị xóa."
        buttonLabel="Xóa khỏi lớp"
        confirm={{
          title: `Xóa ${data.student.name} khỏi lớp?`,
          message:
            "Bài nộp, feedback và file của em trong lớp này sẽ bị xóa. Nếu em không học lớp nào khác, tài khoản cũng bị xóa. Không khôi phục được.",
          confirmLabel: "Xóa khỏi lớp",
        }}
        onConfirm={async () => {
          const res = await fetch(`/api/classes/${classId}/students/${studentId}`, {
            method: "DELETE",
          });
          if (res.ok) {
            window.location.href = `/teacher/classes/${classId}`;
            return null;
          }
          return "Không xóa được học sinh. Thử lại sau.";
        }}
      />
    </div>
  );
}

function ResetPasswordButton({
  classId,
  studentId,
}: {
  classId: string;
  studentId: string;
}) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  async function reset() {
    const ok = await askConfirm({
      title: "Đặt mật khẩu mới cho học sinh này?",
      message: "Mật khẩu cũ sẽ hết dùng được.",
      confirmLabel: "Đặt mật khẩu mới",
    });
    if (!ok) return;
    setBusy(true);
    const res = await fetch(
      `/api/classes/${classId}/students/${studentId}/reset-password`,
      { method: "POST" }
    );
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    setResult(res.ok ? `Mật khẩu mới: ${json.password}` : json.error || "Không đặt lại được.");
  }

  return (
    <div className="ml-auto flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={busy}
        onClick={reset}
        className="rounded-full bg-white/20 border border-white/40 px-4 py-2 text-xs font-bold text-white hover:bg-white/30 transition cursor-pointer"
      >
        {busy ? "Đang đặt lại..." : "Đặt lại mật khẩu"}
      </button>
      {result && (
        <p className="rounded-xl bg-white/95 px-3 py-1.5 text-xs font-bold text-[#163242] select-all">
          {result}
        </p>
      )}
    </div>
  );
}
