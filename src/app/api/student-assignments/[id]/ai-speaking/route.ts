import { after, NextResponse } from "next/server";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getAuthorizedStudentAssignment, getCurrentUser, isMainTeacher } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import {
  claimSpeakingRun,
  getSpeakingDraft,
  lastSpeakingReference,
  runSpeakingDraft,
  speakingAiReady,
} from "@/lib/speaking-ai";
import { guessSpeakingMode } from "@/lib/speaking-ai-core";

/** Gemini listens after the reply has gone out; it needs about half a minute, more when busy. */
export const maxDuration = 300;

const startSchema = z.object({
  versionId: z.string().min(1).max(80),
  mode: z.enum(["drill", "answer"]),
  reference: z.string().max(4000).default(""),
});

type Recording = {
  version_id: string;
  storage_key: string | null;
  title: string;
  prompt: string;
  part_or_task: string;
  skill: string;
};

async function open(context: { params: Promise<{ id: string }> }) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user || user.role !== "teacher") {
    return { denied: NextResponse.json({ error: "Chỉ giáo viên mới dùng được mục này." }, { status: 403 }) };
  }
  const { id } = await context.params;
  const row = await getAuthorizedStudentAssignment(user, id);
  if (!row) {
    return { denied: NextResponse.json({ error: "Không tìm thấy bài này." }, { status: 404 }) };
  }
  return { user, row };
}

/** One submitted version of this very homework, with its recording if there is one. */
function findRecording(studentAssignmentId: string, versionId: string) {
  return queryOne<Recording>(
    `SELECT sv.id as version_id, pf.storage_key, a.title, a.prompt, a.part_or_task, a.skill
     FROM submission_versions sv
     JOIN student_assignments sa ON sa.id = sv.student_assignment_id
     JOIN assignments a ON a.id = sa.assignment_id
     LEFT JOIN private_files pf ON pf.id = sv.audio_file_id
     WHERE sv.id = ? AND sv.student_assignment_id = ?`,
    [versionId, studentAssignmentId]
  );
}

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const opened = await open(context);
  if ("denied" in opened) return opened.denied;
  const versionId = new URL(req.url).searchParams.get("version") ?? "";
  const rec = await findRecording(opened.row.id, versionId);
  if (!rec || rec.skill !== "speaking") {
    return NextResponse.json({ error: "Không tìm thấy bài nộp này." }, { status: 404 });
  }
  return NextResponse.json(
    {
      ready: speakingAiReady(),
      suggestedMode: guessSpeakingMode(`${rec.title}\n${rec.prompt}`),
      reference: await lastSpeakingReference(opened.row.assignment_id),
      draft: await getSpeakingDraft(versionId),
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const opened = await open(context);
  if ("denied" in opened) return opened.denied;
  const { user, row } = opened;

  const parsed = startSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Dữ liệu chưa hợp lệ (danh sách từ tối đa 4000 ký tự)." },
      { status: 400 }
    );
  }
  if (!speakingAiReady()) {
    return NextResponse.json({ error: "Chưa gắn khóa Gemini cho trang web." }, { status: 503 });
  }
  const { versionId, mode } = parsed.data;
  const reference = parsed.data.reference.trim();
  const rec = await findRecording(row.id, versionId);
  if (!rec || rec.skill !== "speaking") {
    return NextResponse.json({ error: "Không tìm thấy bài nộp này." }, { status: 404 });
  }
  if (!rec.storage_key) {
    return NextResponse.json(
      { error: "Bài này không có file ghi âm trong app nên máy không nghe được." },
      { status: 400 }
    );
  }

  const runId = await claimSpeakingRun({
    versionId,
    studentAssignmentId: row.id,
    mode,
    reference,
  });
  if (runId) {
    const storageKey = rec.storage_key;
    after(() =>
      runSpeakingDraft({
        runId,
        versionId,
        storageKey,
        mode,
        part: rec.part_or_task,
        task: rec.prompt || rec.title,
        reference,
        selfName: isMainTeacher(user) ? "Thầy" : "thầy cô",
      })
    );
  }
  return NextResponse.json({ draft: await getSpeakingDraft(versionId) }, { status: 202 });
}
