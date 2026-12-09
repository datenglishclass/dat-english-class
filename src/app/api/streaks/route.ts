import { NextResponse } from "next/server";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getCurrentUser } from "@/lib/auth";
import { getStreakHubData } from "@/lib/streaks";

export async function GET() {
  await ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }
  return NextResponse.json(await getStreakHubData(user));
}
