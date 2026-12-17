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

/** Part/Task choices per skill, for giving and editing homework. */
export const PART_OPTIONS: Record<Skill, string[]> = {
  speaking: ["Part 1", "Part 2", "Part 3"],
  writing: ["Task 1", "Task 2"],
  reading: ["Passage 1", "Passage 2", "Passage 3", "Full test", "Bài luyện"],
  listening: ["Part 1", "Part 2", "Part 3", "Part 4", "Full test", "Bài luyện"],
};

/** Reading/Listening marked by hand: number of correct answers, kept in a feedback. */
export type RlScore = { correct: number; total: number };

export function rlScoreOf(scores: Record<string, number | null> | null | undefined): RlScore | null {
  const correct = scores?.correct;
  const total = scores?.total;
  if (typeof correct !== "number" || typeof total !== "number") return null;
  return { correct, total };
}
