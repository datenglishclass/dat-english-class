import crypto from "node:crypto";
import { execute, queryOne } from "./db";
import { readPrivateFile } from "./storage";
import {
  markSpeaking,
  sniffAudioMime,
  SpeakingAiError,
  type SpeakingDraft,
  type SpeakingMode,
} from "./speaking-ai-core";

/**
 * Keeps one Gemini draft per submitted recording. The draft is a separate thing from
 * feedback: nothing here reaches a student until the teacher copies it into the feedback
 * form and sends it.
 *
 * Env: GEMINI_API_KEY, optional GEMINI_SPEAKING_MODEL.
 */

/** A run older than this was cut off (the server function lives 300 s at most). */
const STALE_MS = 330_000;

export type SpeakingDraftState = {
  versionId: string;
  status: "running" | "done" | "failed";
  mode: SpeakingMode;
  error: string;
  startedAt: string;
  finishedAt: string | null;
  /** The last good draft; stays while a new run is going or after one failed. */
  result: SpeakingDraft | null;
};

type Row = {
  submission_version_id: string;
  status: "running" | "done" | "failed";
  mode: SpeakingMode;
  error: string;
  result_json: string | null;
  started_at: string;
  finished_at: string | null;
};

export function speakingAiReady(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export async function getSpeakingDraft(versionId: string): Promise<SpeakingDraftState | null> {
  const row = await queryOne<Row>(
    `SELECT submission_version_id, status, mode, error, result_json, started_at, finished_at
     FROM ai_speaking_drafts WHERE submission_version_id = ?`,
    [versionId]
  );
  if (!row) return null;
  const cutOff = row.status === "running" && Date.now() - Date.parse(row.started_at) > STALE_MS;
  let result: SpeakingDraft | null = null;
  try {
    result = row.result_json ? (JSON.parse(row.result_json) as SpeakingDraft) : null;
  } catch {
    /* unreadable: treat as no draft */
  }
  return {
    versionId: row.submission_version_id,
    status: cutOff ? "failed" : row.status,
    mode: row.mode,
    error: cutOff ? "Lượt nghe bị ngắt giữa chừng. Bấm thử lại." : row.error,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    result,
  };
}

/** The word list or questions a teacher last pasted for this homework, for any student. */
export async function lastSpeakingReference(assignmentId: string): Promise<string> {
  const row = await queryOne<{ reference: string }>(
    `SELECT d.reference FROM ai_speaking_drafts d
     JOIN student_assignments sa ON sa.id = d.student_assignment_id
     WHERE sa.assignment_id = ?
     ORDER BY d.started_at DESC LIMIT 1`,
    [assignmentId]
  );
  return row?.reference ?? "";
}

/** Claims the recording for one run. Returns null when a run is already going. */
export async function claimSpeakingRun(input: {
  versionId: string;
  studentAssignmentId: string;
  mode: SpeakingMode;
  reference: string;
}): Promise<string | null> {
  const runId = crypto.randomUUID();
  const now = Date.now();
  const { changes } = await execute(
    `INSERT INTO ai_speaking_drafts
       (submission_version_id, student_assignment_id, run_id, status, mode, reference, started_at)
     VALUES (?, ?, ?, 'running', ?, ?, ?)
     ON CONFLICT (submission_version_id) DO UPDATE SET
       run_id = excluded.run_id, status = 'running', mode = excluded.mode,
       reference = excluded.reference, error = '', started_at = excluded.started_at,
       finished_at = NULL
     WHERE ai_speaking_drafts.status <> 'running' OR ai_speaking_drafts.started_at < ?`,
    [
      input.versionId,
      input.studentAssignmentId,
      runId,
      input.mode,
      input.reference,
      new Date(now).toISOString(),
      new Date(now - STALE_MS).toISOString(),
    ]
  );
  return changes > 0 ? runId : null;
}

/** Listens and saves the outcome. Never throws: a failure is stored for the teacher to see. */
export async function runSpeakingDraft(input: {
  runId: string;
  versionId: string;
  storageKey: string;
  mode: SpeakingMode;
  part: string;
  task: string;
  reference: string;
  selfName: string;
}): Promise<void> {
  let result: SpeakingDraft | null = null;
  let error = "";
  try {
    const audio = await readPrivateFile(input.storageKey);
    if (!audio) throw new SpeakingAiError("MISSING", "Không tìm thấy file ghi âm trong kho lưu trữ.");
    const mime = sniffAudioMime(audio);
    if (!mime) {
      throw new SpeakingAiError(
        "FORMAT",
        "Máy không đọc được loại file này. Nhờ học sinh nộp lại dạng m4a hoặc mp3."
      );
    }
    const marked = await markSpeaking({
      apiKey: process.env.GEMINI_API_KEY!.trim(),
      apiBase:
        process.env.VERCEL_ENV === "production" ? undefined : process.env.GEMINI_API_BASE?.trim(),
      model: process.env.GEMINI_SPEAKING_MODEL?.trim() || undefined,
      mode: input.mode,
      audio,
      mime,
      part: input.part,
      task: input.task,
      reference: input.reference,
      selfName: input.selfName,
    });
    result = marked.draft;
  } catch (err) {
    if (!(err instanceof SpeakingAiError)) console.error("speaking-ai failed", err);
    error = err instanceof SpeakingAiError ? err.message : "Có lỗi khi nghe bài. Bấm thử lại.";
  }
  // run_id: a run that was given up on must not overwrite the one that replaced it
  await execute(
    `UPDATE ai_speaking_drafts
     SET status = ?, error = ?, result_json = COALESCE(?, result_json), finished_at = ?
     WHERE submission_version_id = ? AND run_id = ?`,
    [
      result ? "done" : "failed",
      error,
      result ? JSON.stringify(result) : null,
      new Date().toISOString(),
      input.versionId,
      input.runId,
    ]
  ).catch((err) => console.error("speaking-ai: could not save the outcome", err));
}
