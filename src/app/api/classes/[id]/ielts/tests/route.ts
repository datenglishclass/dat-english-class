import { NextResponse } from "next/server";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { assertTeacherOwnsClass, getCurrentUser } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { BridgeError, listIeltsTests, skillOfTest } from "@/lib/ielts-bridge";

/** Tests the linked IELTS class can open (its own + the shared bank), newest first. */
export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  const { id: classId } = await context.params;
  if (!user || user.role !== "teacher" || !(await assertTeacherOwnsClass(user.id, classId))) {
    return NextResponse.json({ error: "Bạn không quản lý lớp này." }, { status: 403 });
  }
  const cls = await queryOne<{ ielts_class_code: string }>(
    "SELECT ielts_class_code FROM classes WHERE id = ?",
    [classId]
  );
  if (!cls?.ielts_class_code) return NextResponse.json({ error: "Lớp chưa nối với IELTS DAT English." }, { status: 409 });
  try {
    const tests = await listIeltsTests(cls.ielts_class_code);
    return NextResponse.json({
      tests: tests.map((t) => ({
        id: t.id,
        title: t.title,
        group: t.group || "",
        bank: Boolean(t.bank),
        skill: skillOfTest(t),
        passages: t.passages.map((p) => ({ n: p.n, title: p.title, count: p.count })),
      })),
    });
  } catch (e) {
    const msg = e instanceof BridgeError ? e.message : "Không lấy được danh sách đề.";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
