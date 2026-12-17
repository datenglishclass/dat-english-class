import { NextResponse } from "next/server";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { assertTeacherOwnsClass, getCurrentUser } from "@/lib/auth";
import { classStrengths } from "@/lib/ielts-strengths";

/** Strengths/weaknesses of the class by question type (Reading/Listening) + Writing/Speaking bands. */
export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  const { id: classId } = await context.params;
  if (!user || user.role !== "teacher" || !(await assertTeacherOwnsClass(user.id, classId))) {
    return NextResponse.json({ error: "Bạn không quản lý lớp này." }, { status: 403 });
  }
  const w = Number(new URL(req.url).searchParams.get("weeks"));
  const weeks = [4, 8, 52].includes(w) ? w : 4;
  return NextResponse.json(await classStrengths(classId, weeks));
}
