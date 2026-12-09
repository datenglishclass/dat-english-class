import webpush from "web-push";
import { after } from "next/server";
import { execute, queryAll } from "./db";

export type PushPayload = {
  title: string;
  body: string;
  /** Page to open when the notification is tapped. */
  url?: string;
  /** Same tag replaces an older notification instead of stacking. */
  tag?: string;
};

let configured: boolean | null = null;

export function getVapidPublicKey(): string {
  return (process.env.VAPID_PUBLIC_KEY || "").trim();
}

/** Push only works once both VAPID keys are set (Vercel env vars). */
export function isPushConfigured(): boolean {
  if (configured !== null) return configured;
  const pub = getVapidPublicKey();
  const priv = (process.env.VAPID_PRIVATE_KEY || "").trim();
  if (!pub || !priv) {
    configured = false;
    return false;
  }
  const subject =
    (process.env.VAPID_SUBJECT || "").trim() || "https://dat-english-class.vercel.app";
  try {
    webpush.setVapidDetails(subject, pub, priv);
    configured = true;
  } catch (err) {
    console.error("VAPID keys rejected", err);
    configured = false;
  }
  return configured;
}

function clip(text: string, max: number): string {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

/** Send now and wait. Dead subscriptions (phone uninstalled, permission revoked) are removed. */
export async function sendPushNow(userIds: string[], payload: PushPayload): Promise<number> {
  const ids = [...new Set(userIds.filter(Boolean))];
  if (ids.length === 0 || !isPushConfigured()) return 0;
  const placeholders = ids.map(() => "?").join(",");
  const subs = await queryAll<{ endpoint: string; p256dh: string; auth: string }>(
    `SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id IN (${placeholders})`,
    ids
  );
  const body = JSON.stringify({
    title: clip(payload.title, 80),
    body: clip(payload.body, 180),
    url: payload.url || "/app",
    tag: payload.tag,
  });
  let delivered = 0;
  await Promise.allSettled(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          body,
          { TTL: 60 * 60 * 24, urgency: "normal" }
        );
        delivered += 1;
      } catch (err) {
        const code = (err as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) {
          await execute("DELETE FROM push_subscriptions WHERE endpoint = ?", [s.endpoint]);
        } else {
          console.error("push failed", code ?? err);
        }
      }
    })
  );
  return delivered;
}

/** Send after the response has gone out, so the teacher's click stays fast. */
export function notifyUsers(userIds: string[], payload: PushPayload): void {
  if (userIds.length === 0 || !isPushConfigured()) return;
  after(async () => {
    try {
      await sendPushNow(userIds, payload);
    } catch (err) {
      console.error("notifyUsers failed", err);
    }
  });
}

/** Different payload per person (e.g. each student's own assignment link), sent after the response. */
export function notifyEach(items: Array<{ userId: string; payload: PushPayload }>): void {
  if (items.length === 0 || !isPushConfigured()) return;
  after(async () => {
    for (const item of items) {
      try {
        await sendPushNow([item.userId], item.payload);
      } catch (err) {
        console.error("notifyEach failed", err);
      }
    }
  });
}

export async function activeTeacherIds(): Promise<string[]> {
  const rows = await queryAll<{ id: string }>(
    "SELECT id FROM users WHERE role = 'teacher' AND disabled = 0"
  );
  return rows.map((r) => r.id);
}
