import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { assertTeacherOwnsClass, getCurrentUser } from "@/lib/auth";
import { execute, queryAll, queryOne } from "@/lib/db";
import {
  BridgeError,
  bridgeConfigured,
  getIeltsClass,
  linkIeltsClass,
  mapIeltsStudent,
  unmapIeltsStudent,
  type IeltsClass,
} from "@/lib/ielts-bridge";

type Ctx = { params: Promise<{ id: string }> };

async function guard(context: Ctx) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  const { id: classId } = await context.params;
  if (!user || user.role !== "teacher" || !(await assertTeacherOwnsClass(user.id, classId))) {
    return { error: NextResponse.json({ error: "Bạn không quản lý lớp này." }, { status: 403 }) };
  }
  return { classId };
}

function fail(e: unknown) {
  const msg = e instanceof BridgeError ? e.message : "Không làm được lúc này. Thử lại sau ít phút.";
  return NextResponse.json({ error: msg }, { status: e instanceof BridgeError ? 400 : 500 });
}

/** Link status + who in this class is paired with whom on IELTS DAT English. */
export async function GET(_req: Request, context: Ctx) {
  const g = await guard(context);
  if ("error" in g) return g.error;
  const cls = await queryOne<{ ielts_class_code: string; ielts_class_name: string }>(
    "SELECT ielts_class_code, ielts_class_name FROM classes WHERE id = ?",
    [g.classId]
  );
  const students = await queryAll<{ id: string; name: string }>(
    `SELECT u.id, u.name FROM class_enrollments ce JOIN users u ON u.id = ce.student_id
     WHERE ce.class_id = ? ORDER BY u.name ASC`,
    [g.classId]
  );
  const base = {
    configured: bridgeConfigured(),
    code: cls?.ielts_class_code || "",
    name: cls?.ielts_class_name || "",
  };
  if (!base.configured || !base.code) return NextResponse.json({ ...base, students, ielts: null });
  let ielts: IeltsClass | null = null;
  let problem = "";
  try {
    ielts = await getIeltsClass(base.code);
  } catch (e) {
    problem = e instanceof BridgeError ? e.message : "Không đọc được lớp bên IELTS DAT English.";
  }
  return NextResponse.json({ ...base, students, ielts, problem });
}

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("link"), code: z.string().trim().min(3).max(12), pin: z.string().trim().min(4).max(12) }),
  z.object({ action: z.literal("map"), studentId: z.string().min(1), ieltsStudentId: z.string().uuid().nullable() }),
  z.object({ action: z.literal("unmap"), studentId: z.string().min(1) }),
]);

export async function POST(req: Request, context: Ctx) {
  const g = await guard(context);
  if ("error" in g) return g.error;
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Thiếu thông tin." }, { status: 400 });
  const d = parsed.data;
  try {
    if (d.action === "link") {
      const info = await linkIeltsClass(d.code.toUpperCase(), d.pin);
      await execute(
        "UPDATE classes SET ielts_class_code = ?, ielts_class_name = ?, ielts_synced_at = NULL WHERE id = ?",
        [info.code, info.name || "", g.classId]
      );
      return NextResponse.json({ ok: true, code: info.code, name: info.name });
    }
    const cls = await queryOne<{ ielts_class_code: string }>(
      "SELECT ielts_class_code FROM classes WHERE id = ?",
      [g.classId]
    );
    if (!cls?.ielts_class_code) return NextResponse.json({ error: "Lớp chưa nối." }, { status: 409 });
    const stu = await queryOne<{ id: string; name: string }>(
      `SELECT u.id, u.name FROM class_enrollments ce JOIN users u ON u.id = ce.student_id
       WHERE ce.class_id = ? AND u.id = ?`,
      [g.classId, d.studentId]
    );
    if (!stu) return NextResponse.json({ error: "Học sinh không có trong lớp." }, { status: 404 });
    if (d.action === "unmap") {
      await unmapIeltsStudent(cls.ielts_class_code, stu.id);
      return NextResponse.json({ ok: true });
    }
    const r = await mapIeltsStudent(cls.ielts_class_code, stu.id, stu.name, d.ieltsStudentId);
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    return fail(e);
  }
}

/** Unlink: homework already given stays, but students can no longer open it until relinked. */
export async function DELETE(_req: Request, context: Ctx) {
  const g = await guard(context);
  if ("error" in g) return g.error;
  await execute(
    "UPDATE classes SET ielts_class_code = '', ielts_class_name = '', ielts_synced_at = NULL WHERE id = ?",
    [g.classId]
  );
  return NextResponse.json({ ok: true });
}
