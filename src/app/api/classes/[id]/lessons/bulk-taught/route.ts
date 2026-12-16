import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { assertTeacherOwnsClass, getCurrentUser } from "@/lib/auth";
import { execute, queryAll } from "@/lib/db";

const schema = z.union([
  /** Mark every lesson up to and including this one as taught. */
  z.object({
    throughOrderIndex: z.number().int().positive(),
    track: z.enum(["ws", "rl"]).default("ws"),
  }),
  /** Undo: put back what the call above returned in `changed`. */
  z.object({
    restore: z
      .array(
        z.object({
          id: z.string().min(1),
          status: z.enum(["not_taught", "partially_taught"]),
          historyLocked: z.boolean(),
        })
      )
      .min(1)
      .max(500),
  }),
]);

/**
 * Catch up a class that started before it was in the app. Dates are left as
 * they were (unknown stays empty) and notes are untouched.
 */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  const { id: classId } = await context.params;
  if (!user || user.role !== "teacher" || !(await assertTeacherOwnsClass(user.id, classId))) {
    return NextResponse.json({ error: "Không có quyền cập nhật lớp này." }, { status: 403 });
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Yêu cầu không hợp lệ." }, { status: 400 });
  }
  const now = new Date().toISOString();

  if ("restore" in parsed.data) {
    for (const l of parsed.data.restore) {
      await execute(
        `UPDATE class_lessons SET status = ?, history_locked = ?, updated_at = ?
         WHERE id = ? AND class_id = ? AND status = 'taught'`,
        [l.status, l.historyLocked ? 1 : 0, now, l.id, classId]
      );
    }
    return NextResponse.json({ ok: true });
  }

  const rows = await queryAll<{ id: string; status: string; history_locked: number }>(
    `SELECT id, status, history_locked FROM class_lessons
     WHERE class_id = ? AND track = ? AND order_index <= ? AND status <> 'taught'`,
    [classId, parsed.data.track, parsed.data.throughOrderIndex]
  );
  await execute(
    `UPDATE class_lessons SET status = 'taught', history_locked = 1, updated_at = ?
     WHERE class_id = ? AND track = ? AND order_index <= ? AND status <> 'taught'`,
    [now, classId, parsed.data.track, parsed.data.throughOrderIndex]
  );
  return NextResponse.json({
    changed: rows.map((r) => ({
      id: r.id,
      status: r.status,
      historyLocked: Number(r.history_locked) === 1,
    })),
  });
}
