import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { execute, queryOne } from "@/lib/db";
import { getVapidPublicKey, isPushConfigured } from "@/lib/push";

export const dynamic = "force-dynamic";

/** Only the browsers' own push services; anything else would let a user make us call any URL. */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^android\.googleapis\.com$/,
  /^web\.push\.apple\.com$/,
  /(^|\.)push\.services\.mozilla\.com$/,
  /\.notify\.windows\.com$/,
];

function isPushServiceUrl(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && PUSH_HOSTS.some((re) => re.test(u.hostname));
  } catch {
    return false;
  }
}

const subSchema = z.object({
  endpoint: z.string().url().max(1000),
  keys: z.object({
    p256dh: z.string().min(10).max(300),
    auth: z.string().min(8).max(100),
  }),
});

/** Public key for the browser + whether this device is already on file. */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  const endpoint = new URL(req.url).searchParams.get("endpoint");
  let subscribed = false;
  if (endpoint) {
    const row = await queryOne(
      "SELECT endpoint FROM push_subscriptions WHERE endpoint = ? AND user_id = ?",
      [endpoint, user.id]
    );
    subscribed = Boolean(row);
  }
  return NextResponse.json({
    enabled: isPushConfigured(),
    publicKey: isPushConfigured() ? getVapidPublicKey() : null,
    subscribed,
  });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  if (!isPushConfigured()) {
    return NextResponse.json({ error: "Máy chủ chưa bật thông báo." }, { status: 503 });
  }
  const parsed = subSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu đăng ký không hợp lệ." }, { status: 400 });
  }
  const { endpoint, keys } = parsed.data;
  if (!isPushServiceUrl(endpoint)) {
    return NextResponse.json({ error: "Địa chỉ đăng ký không hợp lệ." }, { status: 400 });
  }
  const ua = (req.headers.get("user-agent") || "").slice(0, 300);
  // One endpoint = one phone/browser. If someone else logs in on it, it moves to them.
  await execute(
    `INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth, user_agent, created_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh,
       auth = excluded.auth, user_agent = excluded.user_agent`,
    [endpoint, user.id, keys.p256dh, keys.auth, ua, new Date().toISOString()]
  );
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { endpoint?: string } | null;
  if (!body?.endpoint) return NextResponse.json({ error: "Thiếu endpoint." }, { status: 400 });
  await execute("DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?", [
    body.endpoint,
    user.id,
  ]);
  return NextResponse.json({ ok: true });
}
