"use client";

export type PushState =
  | "loading"
  | "unsupported" // browser has no push at all
  | "ios-needs-install" // iPhone/iPad Safari tab: must add to Home Screen first
  | "server-off" // VAPID keys not set yet
  | "denied" // user blocked notifications for this site
  | "off" // can be turned on
  | "on";

export function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1)
  );
}

export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function getRegistration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration("/");
  if (existing) return existing;
  await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  return navigator.serviceWorker.ready;
}

export async function readPushState(): Promise<PushState> {
  const supported =
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;
  if (!supported) return isIos() && !isStandalone() ? "ios-needs-install" : "unsupported";

  const reg = await getRegistration();
  const sub = await reg.pushManager.getSubscription();
  const qs = sub ? `?endpoint=${encodeURIComponent(sub.endpoint)}` : "";
  const res = await fetch(`/api/push/subscribe${qs}`, { cache: "no-store" });
  if (!res.ok) return "unsupported";
  const info = (await res.json()) as { enabled: boolean; subscribed: boolean };
  if (!info.enabled) return "server-off";
  if (Notification.permission === "denied") return "denied";
  if (sub && Notification.permission === "granted") {
    // Subscribed in the browser but not on file for this account (e.g. another login): re-save.
    if (!info.subscribed) await saveSubscription(sub);
    return "on";
  }
  return "off";
}

async function saveSubscription(sub: PushSubscription): Promise<void> {
  const res = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(sub.toJSON()),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "Không lưu được đăng ký thông báo.");
  }
}

/** Must run from a tap: iOS refuses permission prompts that are not user-initiated. */
export async function enablePush(): Promise<PushState> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "off";
  const res = await fetch("/api/push/subscribe", { cache: "no-store" });
  const info = (await res.json()) as { enabled: boolean; publicKey: string | null };
  if (!info.enabled || !info.publicKey) return "server-off";
  const reg = await getRegistration();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(info.publicKey),
    });
  }
  await saveSubscription(sub);
  return "on";
}

export async function disablePush(): Promise<PushState> {
  const reg = await getRegistration();
  const sub = await reg.pushManager.getSubscription();
  if (sub) {
    await fetch("/api/push/subscribe", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: sub.endpoint }),
    }).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  }
  return "off";
}

/** Called on logout so the next person on this phone doesn't get this account's messages. */
export async function forgetPushOnThisDevice(): Promise<void> {
  try {
    if (!("serviceWorker" in navigator)) return;
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    await fetch("/api/push/subscribe", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: sub.endpoint }),
    });
  } catch {
    /* logging out must never fail because of this */
  }
}
