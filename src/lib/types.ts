export type UserRole = "teacher" | "student";

export type Skill = "speaking" | "writing" | "reading" | "listening";
export type LessonSkill = "speaking" | "writing" | "mixed" | "reading" | "listening";
export type LessonStatus = "not_taught" | "partially_taught" | "taught";

export type AssignmentStatus =
  | "not_submitted"
  | "pending_feedback"
  | "revision_requested"
  | "pending_recheck"
  | "completed";

export type FeedbackStatus = "draft" | "sent";
export type RecheckOutcome = "improved" | "needs_more_practice";

export interface FeedbackAnchor {
  type: "timestamp" | "quote";
  ref: string;
  note?: string;
}

export interface CriteriaScores {
  // Speaking: FC, LR, GRA, P | Writing: TR, CC, LR, GRA
  [key: string]: number | null | undefined;
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  avatarColor: string;
}

export const ASSIGNMENT_STATUS_LABELS: Record<AssignmentStatus, string> = {
  not_submitted: "Chưa nộp",
  pending_feedback: "Chờ feedback",
  revision_requested: "Chờ nộp bài sửa",
  pending_recheck: "Chờ kiểm tra lại",
  completed: "Hoàn tất",
};

export const LESSON_STATUS_LABELS: Record<LessonStatus, string> = {
  not_taught: "Chưa dạy",
  partially_taught: "Dạy một phần",
  taught: "Đã dạy",
};

export const SPEAKING_CRITERIA = [
  { key: "FC", label: "Fluency & Coherence" },
  { key: "LR", label: "Lexical Resource" },
  { key: "GRA", label: "Grammatical Range" },
  { key: "P", label: "Pronunciation" },
] as const;

export const WRITING_CRITERIA = [
  { key: "TR", label: "Task Response / Achievement" },
  { key: "CC", label: "Coherence & Cohesion" },
  { key: "LR", label: "Lexical Resource" },
  { key: "GRA", label: "Grammatical Range" },
] as const;
