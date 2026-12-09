import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { unreadCount } from "@/lib/messages";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ unread: 0 }, { status: 401 });
  return NextResponse.json({ unread: await unreadCount(user) });
}
