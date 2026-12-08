import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getAuthorizedStudentAssignment, getCurrentUser } from "@/lib/auth";
import { getDb, getPrivateStorageDir } from "@/lib/db";
import { recordStudentStreakActivity } from "@/lib/streaks";

const MAX_AUDIO_BYTES = 25 * 1024 * 1024; // 25MB

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }

  const { id: studentAssignmentId } = await context.params;
  const authRow = getAuthorizedStudentAssignment(user, studentAssignmentId);
  if (!authRow) {
    return NextResponse.json(
      { error: "Bạn không có quyền nộp bài cho mục này." },
      { status: 403 }
    );
  }

  const contentType = req.headers.get("content-type") || "";
  let contentText = "";
  let externalUrl = "";
  let uploadedAudioFile: File | null = null;

  if (contentType.includes("multipart/form-data")) {
    const formData = await req.formData();
    contentText = String(formData.get("contentText") ?? "").trim();
    externalUrl = String(formData.get("externalUrl") ?? "").trim();
    const fileField = formData.get("audioFile");
    if (fileField && fileField instanceof File && fileField.size > 0) {
      if (fileField.size > MAX_AUDIO_BYTES) {
        return NextResponse.json(
          { error: "File ghi âm vượt quá giới hạn 25MB." },
          { status: 400 }
        );
      }
      uploadedAudioFile = fileField;
    }
  } else {
    const body = await req.json();
    contentText = String(body.contentText ?? "").trim();
    externalUrl = String(body.externalUrl ?? "").trim();
  }

  if (!contentText && !externalUrl && !uploadedAudioFile) {
    return NextResponse.json(
      { error: "Vui lòng nhập nội dung bài làm, dán link hoặc tải file ghi âm." },
      { status: 400 }
    );
  }

  const db = getDb();
  const now = new Date().toISOString();

  let audioFileId: string | null = null;
  if (uploadedAudioFile) {
    const ext = path.extname(uploadedAudioFile.name || ".webm") || ".webm";
    const safeExt = ext.replace(/[^a-zA-Z0-9.]/g, "").slice(0, 10) || ".audio";
    const storageKey = `${crypto.randomUUID()}${safeExt}`;
    const destPath = path.join(getPrivateStorageDir(), storageKey);
    const arrayBuf = await uploadedAudioFile.arrayBuffer();
    fs.writeFileSync(destPath, Buffer.from(arrayBuf));

    audioFileId = `file-${crypto.randomUUID().slice(0, 8)}`;
    db.prepare(
      `INSERT INTO private_files (id, owner_student_id, class_id, student_assignment_id, original_name, mime_type, size_bytes, storage_key, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      audioFileId,
      authRow.student_id,
      authRow.class_id,
      studentAssignmentId,
      uploadedAudioFile.name || `recording${safeExt}`,
      uploadedAudioFile.type || "audio/mpeg",
      uploadedAudioFile.size,
      storageKey,
      now
    );
  }

  const maxRow = db
    .prepare(
      "SELECT COALESCE(MAX(version_number), 0) as max_v FROM submission_versions WHERE student_assignment_id = ?"
    )
    .get(studentAssignmentId) as { max_v: number };

  const nextVersion = maxRow.max_v + 1;
  const subId = `sub-${crypto.randomUUID().slice(0, 8)}`;

  db.prepare(
    `INSERT INTO submission_versions (id, student_assignment_id, version_number, content_text, external_url, audio_file_id, submitted_at, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    subId,
    studentAssignmentId,
    nextVersion,
    contentText,
    externalUrl,
    audioFileId,
    now,
    user.id
  );

  // Version 1 -> Chờ feedback; Version >= 2 -> Chờ kiểm tra lại
  const nextStatus = nextVersion === 1 ? "pending_feedback" : "pending_recheck";
  db.prepare(
    "UPDATE student_assignments SET status = ?, updated_at = ? WHERE id = ?"
  ).run(nextStatus, now, studentAssignmentId);

  // Automatically record homework streak activity for the student
  const streakUpdate = recordStudentStreakActivity(authRow.student_id);

  return NextResponse.json(
    {
      id: subId,
      versionNumber: nextVersion,
      status: nextStatus,
      audioFileId,
      streak: streakUpdate,
    },
    { status: 201 }
  );
}
