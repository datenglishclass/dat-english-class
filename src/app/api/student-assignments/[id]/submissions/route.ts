import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getAuthorizedStudentAssignment, getCurrentUser } from "@/lib/auth";
import { execute, queryOne } from "@/lib/db";
import { savePrivateFile } from "@/lib/storage";
import {
  MAX_UPLOAD_BYTES,
  makeStorageKey,
  resolveUploadTicket,
  type ResolvedUpload,
} from "@/lib/uploads";
import { recordStudentStreakActivity } from "@/lib/streaks";
import { activeTeacherIds, notifyUsers } from "@/lib/push";


export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }

  const { id: studentAssignmentId } = await context.params;
  const authRow = await getAuthorizedStudentAssignment(user, studentAssignmentId);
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
  let directUpload: ResolvedUpload | null = null;

  if (contentType.includes("multipart/form-data")) {
    const formData = await req.formData();
    contentText = String(formData.get("contentText") ?? "").trim();
    externalUrl = String(formData.get("externalUrl") ?? "").trim();
    const fileField = formData.get("audioFile");
    if (fileField && fileField instanceof File && fileField.size > 0) {
      if (fileField.size > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: "File ghi âm vượt quá giới hạn 25MB." },
          { status: 400 }
        );
      }
      uploadedAudioFile = fileField;
    }
    const ticket = formData.get("audioFileTicket");
    if (!uploadedAudioFile && typeof ticket === "string" && ticket) {
      const resolved = await resolveUploadTicket(
        ticket,
        studentAssignmentId,
        user.id,
        "submission"
      );
      if ("error" in resolved) {
        return NextResponse.json({ error: resolved.error }, { status: 400 });
      }
      directUpload = resolved;
    }
  } else {
    const body = await req.json();
    contentText = String(body.contentText ?? "").trim();
    externalUrl = String(body.externalUrl ?? "").trim();
  }

  if (!contentText && !externalUrl && !uploadedAudioFile && !directUpload) {
    return NextResponse.json(
      { error: "Vui lòng nhập nội dung bài làm, dán link hoặc tải file ghi âm." },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();

  let audioFileId: string | null = null;
  if (uploadedAudioFile) {
    const storageKey = makeStorageKey("submission", uploadedAudioFile.name);
    const mimeType = uploadedAudioFile.type || "audio/mpeg";
    const arrayBuf = await uploadedAudioFile.arrayBuffer();
    await savePrivateFile(storageKey, Buffer.from(arrayBuf), mimeType);
    directUpload = {
      storageKey,
      name: uploadedAudioFile.name || `recording${storageKey.slice(storageKey.lastIndexOf("."))}`,
      mimeType,
      size: uploadedAudioFile.size,
    };
  }
  if (directUpload) {

    audioFileId = `file-${crypto.randomUUID().slice(0, 8)}`;
    await execute(
      `INSERT INTO private_files (id, owner_student_id, class_id, student_assignment_id, original_name, mime_type, size_bytes, storage_key, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        audioFileId,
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

  const maxRow = await queryOne<{ max_v: number }>(
    "SELECT COALESCE(MAX(version_number), 0) as max_v FROM submission_versions WHERE student_assignment_id = ?",
    [studentAssignmentId]
  );

  const nextVersion = Number(maxRow?.max_v ?? 0) + 1;
  const subId = `sub-${crypto.randomUUID().slice(0, 8)}`;

  await execute(
    `INSERT INTO submission_versions (id, student_assignment_id, version_number, content_text, external_url, audio_file_id, submitted_at, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      subId,
      studentAssignmentId,
      nextVersion,
      contentText,
      externalUrl,
      audioFileId,
      now,
      user.id,
    ]
  );

  const nextStatus = nextVersion === 1 ? "pending_feedback" : "pending_recheck";
  await execute(
    "UPDATE student_assignments SET status = ?, updated_at = ? WHERE id = ?",
    [nextStatus, now, studentAssignmentId]
  );

  const streakUpdate = await recordStudentStreakActivity(authRow.student_id);

  if (user.role === "student") {
    const asg = await queryOne<{ title: string }>(
      "SELECT title FROM assignments WHERE id = ?",
      [authRow.assignment_id]
    );
    notifyUsers(await activeTeacherIds(), {
      title: nextVersion === 1 ? `${user.name} đã nộp bài` : `${user.name} đã nộp bản sửa`,
      body: asg?.title ?? "Bài tập",
      url: `/teacher/grading/${studentAssignmentId}`,
      tag: `submit-${studentAssignmentId}`,
    });
  }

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
