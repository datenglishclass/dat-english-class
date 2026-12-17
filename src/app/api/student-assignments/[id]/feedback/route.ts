import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getAuthorizedStudentAssignment, getCurrentUser } from "@/lib/auth";
import { execute, queryOne } from "@/lib/db";
import { savePrivateFile } from "@/lib/storage";
import { notifyUsers } from "@/lib/push";
import {
  MAX_UPLOAD_BYTES,
  makeStorageKey,
  resolveUploadTicket,
  type ResolvedUpload,
} from "@/lib/uploads";


const anchorSchema = z.object({
  type: z.enum(["timestamp", "quote"]),
  ref: z.string().min(1),
  note: z.string().optional(),
});

const feedbackSchema = z.object({
  feedbackId: z.string().optional(),
  submissionVersionId: z.string().nullable().optional(),
  status: z.enum(["draft", "sent"]),
  strengths: z.string().default(""),
  areasToImprove: z.string().default(""),
  nextActionGoal: z.string().default(""),
  anchors: z.array(anchorSchema).default([]),
  criteriaScores: z
    .record(z.string(), z.union([z.number(), z.null()]))
    .nullable()
    .optional(),
  requireRevision: z.boolean().default(false),
  recheckOutcome: z.enum(["improved", "needs_more_practice"]).nullable().optional(),
  teacherPrivateNote: z.string().default(""),
  existingFeedbackFileId: z.string().nullable().optional(),
  // Reading/Listening handed in on Docs: correct answers out of the total
  rlScore: z
    .object({
      correct: z.number().int().min(0).max(500),
      total: z.number().int().min(1).max(500),
    })
    .nullable()
    .optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json(
      { error: "Chỉ giáo viên mới được ghi feedback." },
      { status: 403 }
    );
  }

  const { id: studentAssignmentId } = await context.params;
  const authRow = await getAuthorizedStudentAssignment(user, studentAssignmentId);
  if (!authRow) {
    return NextResponse.json(
      { error: "Bạn không có quyền chấm bài tập này." },
      { status: 403 }
    );
  }

  const contentType = req.headers.get("content-type") || "";
  let rawPayload: unknown;
  let uploadedDocFile: File | null = null;
  let directUpload: ResolvedUpload | null = null;

  if (contentType.includes("multipart/form-data")) {
    const fd = await req.formData();
    const payloadStr = String(fd.get("payload") ?? "{}");
    try {
      rawPayload = JSON.parse(payloadStr);
    } catch {
      return NextResponse.json(
        { error: "Dữ liệu feedback không hợp lệ." },
        { status: 400 }
      );
    }
    const fileField = fd.get("feedbackFile");
    if (fileField && fileField instanceof File && fileField.size > 0) {
      if (fileField.size > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: "File sửa bài vượt quá giới hạn 25MB." },
          { status: 400 }
        );
      }
      uploadedDocFile = fileField;
    }
    const ticket = fd.get("feedbackFileTicket");
    if (!uploadedDocFile && typeof ticket === "string" && ticket) {
      const resolved = await resolveUploadTicket(
        ticket,
        studentAssignmentId,
        user.id,
        "feedback"
      );
      if ("error" in resolved) {
        return NextResponse.json({ error: resolved.error }, { status: 400 });
      }
      directUpload = resolved;
    }
  } else {
    rawPayload = await req.json();
  }

  const parsed = feedbackSchema.safeParse(rawPayload);
  if (!parsed.success) {
    const badScore = parsed.error.issues.some((i) => i.path[0] === "rlScore");
    return NextResponse.json(
      {
        error: badScore
          ? "Số câu đúng và tổng số câu phải là số nguyên (tổng từ 1 đến 500)."
          : "Dữ liệu feedback chưa hợp lệ.",
      },
      { status: 400 }
    );
  }

  // Reading/Listening not on IELTS DAT English is marked here by the number of correct answers
  const kind = await queryOne<{ skill: string; ielts_test_id: string }>(
    "SELECT skill, ielts_test_id FROM assignments WHERE id = ?",
    [authRow.assignment_id]
  );
  const markedRl =
    Boolean(kind) && (kind!.skill === "reading" || kind!.skill === "listening") && !kind!.ielts_test_id;
  const rlScore = markedRl ? parsed.data.rlScore ?? null : null;
  if (rlScore && rlScore.correct > rlScore.total) {
    return NextResponse.json(
      { error: "Số câu đúng không được lớn hơn tổng số câu." },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();

  // Save uploaded Word/Doc/PDF graded file into private storage (Supabase Storage or local)
  let feedbackFileId: string | null = parsed.data.existingFeedbackFileId ?? null;
  if (uploadedDocFile) {
    const storageKey = makeStorageKey("feedback", uploadedDocFile.name);
    const mimeType =
      uploadedDocFile.type ||
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    const arrayBuf = await uploadedDocFile.arrayBuffer();
    await savePrivateFile(storageKey, Buffer.from(arrayBuf), mimeType);
    directUpload = {
      storageKey,
      name: uploadedDocFile.name || `feedback${storageKey.slice(storageKey.lastIndexOf("."))}`,
      mimeType,
      size: uploadedDocFile.size,
    };
  }
  if (directUpload) {
    feedbackFileId = `file-${crypto.randomUUID().slice(0, 8)}`;
    await execute(
      `INSERT INTO private_files (id, owner_student_id, class_id, student_assignment_id, original_name, mime_type, size_bytes, storage_key, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        feedbackFileId,
        authRow.student_id,
        authRow.class_id,
        studentAssignmentId,
        directUpload.name,
        directUpload.mimeType,
        directUpload.size,
        directUpload.storageKey,
        now,
      ]
    );
  }

  let sanitizedScores: Record<string, number | null> | null = null;
  if (markedRl) {
    sanitizedScores = rlScore ? { correct: rlScore.correct, total: rlScore.total } : null;
  } else if (parsed.data.criteriaScores) {
    const cleaned: Record<string, number | null> = {};
    let hasAnyNumeric = false;
    for (const [k, v] of Object.entries(parsed.data.criteriaScores)) {
      if (typeof v === "number" && !Number.isNaN(v) && v >= 0 && v <= 9) {
        cleaned[k] = v;
        hasAnyNumeric = true;
      } else {
        cleaned[k] = null;
      }
    }
    sanitizedScores = hasAnyNumeric ? cleaned : null;
  }

  if (parsed.data.status === "sent") {
    if (
      !parsed.data.strengths.trim() &&
      !parsed.data.areasToImprove.trim() &&
      !parsed.data.nextActionGoal.trim() &&
      !feedbackFileId &&
      !rlScore
    ) {
      return NextResponse.json(
        {
          error: markedRl
            ? "Vui lòng nhập điểm hoặc nhận xét trước khi gửi."
            : "Vui lòng nhập nhận xét hoặc đính kèm file Word/Doc sửa bài trước khi gửi.",
        },
        { status: 400 }
      );
    }
  }

  const sentAt = parsed.data.status === "sent" ? now : null;
  const anchorsJson = JSON.stringify(parsed.data.anchors);
  const scoresJson = sanitizedScores ? JSON.stringify(sanitizedScores) : null;

  let feedbackId = parsed.data.feedbackId;
  if (feedbackId) {
    const exists = await queryOne(
      "SELECT id FROM feedbacks WHERE id = ? AND student_assignment_id = ?",
      [feedbackId, studentAssignmentId]
    );
    if (!exists) {
      feedbackId = undefined;
    }
  }

  if (feedbackId) {
    await execute(
      `UPDATE feedbacks
       SET submission_version_id = ?,
           status = ?,
           strengths = ?,
           areas_to_improve = ?,
           next_action_goal = ?,
           anchors_json = ?,
           criteria_scores_json = ?,
           require_revision = ?,
           recheck_outcome = ?,
           teacher_private_note = ?,
           feedback_file_id = COALESCE(?, feedback_file_id),
           sent_at = COALESCE(?, sent_at),
           updated_at = ?
       WHERE id = ?`,
      [
        parsed.data.submissionVersionId ?? null,
        parsed.data.status,
        parsed.data.strengths.trim(),
        parsed.data.areasToImprove.trim(),
        parsed.data.nextActionGoal.trim(),
        anchorsJson,
        scoresJson,
        parsed.data.requireRevision ? 1 : 0,
        parsed.data.recheckOutcome ?? null,
        parsed.data.teacherPrivateNote.trim(),
        feedbackFileId,
        sentAt,
        now,
        feedbackId,
      ]
    );
  } else {
    feedbackId = `fb-${crypto.randomUUID().slice(0, 8)}`;
    await execute(
      `INSERT INTO feedbacks
       (id, student_assignment_id, submission_version_id, teacher_id, status, strengths, areas_to_improve, next_action_goal, anchors_json, criteria_scores_json, require_revision, recheck_outcome, teacher_private_note, feedback_file_id, sent_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        feedbackId,
        studentAssignmentId,
        parsed.data.submissionVersionId ?? null,
        user.id,
        parsed.data.status,
        parsed.data.strengths.trim(),
        parsed.data.areasToImprove.trim(),
        parsed.data.nextActionGoal.trim(),
        anchorsJson,
        scoresJson,
        parsed.data.requireRevision ? 1 : 0,
        parsed.data.recheckOutcome ?? null,
        parsed.data.teacherPrivateNote.trim(),
        feedbackFileId,
        sentAt,
        now,
        now,
      ]
    );
  }

  let newAssignmentStatus = authRow.status;
  if (parsed.data.status === "sent") {
    if (parsed.data.recheckOutcome === "improved") {
      newAssignmentStatus = "completed";
    } else if (parsed.data.recheckOutcome === "needs_more_practice") {
      newAssignmentStatus = "revision_requested";
    } else if (parsed.data.requireRevision) {
      newAssignmentStatus = "revision_requested";
    } else {
      newAssignmentStatus = "completed";
    }

    await execute(
      "UPDATE student_assignments SET status = ?, updated_at = ? WHERE id = ?",
      [newAssignmentStatus, now, studentAssignmentId]
    );
    // The score shows in the trackers and on the student's home page once it is sent
    if (rlScore) {
      await execute(
        `UPDATE student_assignments
         SET score = ?, score_total = ?, score_band = NULL, scored_at = ?
         WHERE id = ?`,
        [rlScore.correct, rlScore.total, now, studentAssignmentId]
      );
    }

    const asg = await queryOne<{ title: string }>(
      "SELECT title FROM assignments WHERE id = ?",
      [authRow.assignment_id]
    );
    notifyUsers([authRow.student_id], {
      title:
        newAssignmentStatus === "revision_requested"
          ? "Thầy cô nhờ bạn sửa bài"
          : "Bài của bạn đã có feedback",
      body: asg?.title ?? "Bài tập",
      url: `/student/assignments/${studentAssignmentId}`,
      tag: `feedback-${studentAssignmentId}`,
    });
  }

  return NextResponse.json({
    id: feedbackId,
    status: parsed.data.status,
    assignmentStatus: newAssignmentStatus,
    feedbackFileId,
  });
}
