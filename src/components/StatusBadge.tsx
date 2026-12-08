"use client";

import type { AssignmentStatus, LessonStatus } from "@/lib/types";
import { ASSIGNMENT_STATUS_LABELS, LESSON_STATUS_LABELS } from "@/lib/types";

const ASSIGNMENT_STYLES: Record<AssignmentStatus, string> = {
  not_submitted: "bg-slate-100 text-slate-700 border-slate-200",
  pending_feedback: "bg-orange-50 text-orange-700 border-orange-200",
  revision_requested: "bg-amber-50 text-amber-800 border-amber-200",
  pending_recheck: "bg-cyan-50 text-teal-800 border-teal-200",
  completed: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

const ASSIGNMENT_DOTS: Record<AssignmentStatus, string> = {
  not_submitted: "bg-slate-400",
  pending_feedback: "bg-orange-500",
  revision_requested: "bg-amber-500",
  pending_recheck: "bg-teal-500",
  completed: "bg-emerald-500",
};

export function AssignmentStatusBadge({ status }: { status: string }) {
  const safe = (
    status in ASSIGNMENT_STATUS_LABELS ? status : "not_submitted"
  ) as AssignmentStatus;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${ASSIGNMENT_STYLES[safe]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${ASSIGNMENT_DOTS[safe]}`} />
      {ASSIGNMENT_STATUS_LABELS[safe]}
    </span>
  );
}

const LESSON_STYLES: Record<LessonStatus, string> = {
  not_taught: "bg-slate-100 text-slate-600 border-slate-200",
  partially_taught: "bg-orange-50 text-orange-700 border-orange-200",
  taught: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

export function LessonStatusBadge({ status }: { status: string }) {
  const safe = (
    status in LESSON_STATUS_LABELS ? status : "not_taught"
  ) as LessonStatus;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${LESSON_STYLES[safe]}`}
    >
      {LESSON_STATUS_LABELS[safe]}
    </span>
  );
}

export function SkillBadge({
  skill,
  partOrTask,
}: {
  skill: string;
  partOrTask?: string;
}) {
  const isSpeaking = skill === "speaking";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${
        isSpeaking
          ? "bg-[#e3f7f6] text-[#0f766e] border border-[#b4e8e4]"
          : "bg-[#fff3e4] text-[#c25e00] border border-[#ffd8ad]"
      }`}
    >
      {isSpeaking ? "Speaking" : skill === "writing" ? "Writing" : "Tổng hợp"}
      {partOrTask ? ` · ${partOrTask}` : ""}
    </span>
  );
}
