import { NextResponse } from "next/server";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { assertTeacherOwnsClass, getCurrentUser } from "@/lib/auth";
import { BridgeError, syncIeltsResults } from "@/lib/ielts-bridge";

/** Pull Reading/Listening scores now. `?force=1` skips the one-minute throttle. */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  const { id: classId } = await context.params;
  if (!user || user.role !== "teacher" || !(await assertTeacherOwnsClass(user.id, classId))) {
    return NextResponse.json({ error: "Bạn không quản lý lớp này." }, { status: 403 });
  }
  const force = new URL(req.url).searchParams.get("force") === "1";
  try {
    return NextResponse.json(await syncIeltsResults(classId, { force }));
  } catch (e) {
    const msg = e instanceof BridgeError ? e.message : "Không lấy được điểm lúc này.";
    return NextResponse.json({ error: msg, changed: 0 }, { status: 502 });
  }
}
