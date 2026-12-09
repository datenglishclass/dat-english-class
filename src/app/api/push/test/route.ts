import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { isPushConfigured, sendPushNow } from "@/lib/push";

export const dynamic = "force-dynamic";

/** "Gửi thử" button: a notification to every device of the signed-in user. */
export async function POST() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  if (!isPushConfigured()) {
    return NextResponse.json({ error: "Máy chủ chưa bật thông báo." }, { status: 503 });
  }
  const delivered = await sendPushNow([user.id], {
    title: "Thông báo đã hoạt động",
    body: "Từ giờ bạn sẽ nhận tin nhắn và nhắc bài tập trên máy này.",
    url: "/app",
    tag: "push-test",
  });
  return NextResponse.json({ ok: true, delivered });
}
