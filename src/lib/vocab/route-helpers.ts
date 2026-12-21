import { NextResponse } from "next/server";
import { ensureBootstrapped } from "../bootstrap";
import { getCurrentUser } from "../auth";
import type { SessionUser } from "../types";
import { VocabError, resetLaunchDayCramming } from "./server";

let launchFix: Promise<unknown> | null = null;

/** Run a vocab API handler: signed-in check, VocabError → its status, JSON out. */
export async function vocabRoute(
  run: (user: SessionUser) => Promise<unknown>,
  opts: { role?: "teacher" | "student" } = {}
): Promise<NextResponse> {
  await ensureBootstrapped();
  launchFix ??= resetLaunchDayCramming().catch((err) => {
    launchFix = null;
    console.error("vocab launch-day reset failed", err);
  });
  await launchFix;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  if (opts.role && user.role !== opts.role) {
    return NextResponse.json(
      { error: opts.role === "teacher" ? "Chỉ thầy cô mới làm được việc này." : "Chỉ học sinh mới làm được việc này." },
      { status: 403 }
    );
  }
  try {
    return NextResponse.json(await run(user));
  } catch (err) {
    if (err instanceof VocabError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("vocab route failed", err);
    return NextResponse.json({ error: "Có lỗi, thử lại sau nhé." }, { status: 500 });
  }
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = await req.json();
    return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  } catch {
    throw new VocabError(400, "Dữ liệu gửi lên không đọc được.");
  }
}
