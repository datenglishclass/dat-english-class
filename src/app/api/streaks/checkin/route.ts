import { NextResponse } from "next/server";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { getCurrentUser } from "@/lib/auth";
import { getStreakHubData, recordStudentStreakActivity } from "@/lib/streaks";

export async function POST() {
  ensureBootstrapped();
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }
  if (user.role !== "student") {
    return NextResponse.json(
      { error: "Chỉ học sinh mới có thể điểm danh giữ chuỗi." },
      { status: 403 }
    );
  }

  const result = recordStudentStreakActivity(user.id);
  const hub = getStreakHubData(user);

  return NextResponse.json({
    ...result,
    hub,
  });
}
