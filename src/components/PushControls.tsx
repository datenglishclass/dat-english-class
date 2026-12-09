"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Bell, BellOff, BellRing, Smartphone, X } from "lucide-react";
import {
  disablePush,
  enablePush,
  readPushState,
  type PushState,
} from "@/lib/push-client";

function usePushState() {
  const [state, setState] = useState<PushState>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    readPushState()
      .then((s) => alive && setState(s))
      .catch(() => alive && setState("unsupported"));
    return () => {
      alive = false;
    };
  }, []);

  const run = useCallback(async (fn: () => Promise<PushState>) => {
    setBusy(true);
    setError("");
    try {
      setState(await fn());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Có lỗi, thử lại sau.");
    } finally {
      setBusy(false);
    }
  }, []);

  return {
    state,
    busy,
    error,
    turnOn: () => run(enablePush),
    turnOff: () => run(disablePush),
  };
}

const STATE_TEXT: Record<PushState, string> = {
  loading: "Đang kiểm tra máy này…",
  unsupported:
    "Trình duyệt này chưa hỗ trợ thông báo. Trên Android hãy mở bằng Chrome; trên iPhone cần iOS 16.4 trở lên.",
  "ios-needs-install":
    "Trên iPhone, thông báo chỉ chạy khi app đã được thêm vào Màn hình chính và mở từ biểu tượng đó.",
  "server-off": "Thầy cô chưa bật thông báo cho lớp. Tin nhắn vẫn xem được trong mục Tin nhắn.",
  denied:
    "Máy này đang chặn thông báo của lớp. Vào Cài đặt của trình duyệt (hoặc của điện thoại), mục Thông báo, cho phép DAT'S ENGLISH CLASS rồi mở lại app.",
  off: "Bật để nhận tin nhắn của thầy cô, bài tập mới và nhắc hạn nộp ngay trên màn hình khóa.",
  on: "Đã bật trên máy này. Mỗi điện thoại hoặc máy tính cần bật riêng.",
};

/** Full card for the account page. */
export function PushSettingsCard() {
  const { state, busy, error, turnOn, turnOff } = usePushState();
  const [testMsg, setTestMsg] = useState("");

  async function sendTest() {
    setTestMsg("");
    const res = await fetch("/api/push/test", { method: "POST" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setTestMsg(data.error || "Không gửi được.");
    else if (!data.delivered) setTestMsg("Chưa có máy nào nhận. Thử tắt rồi bật lại.");
    else setTestMsg("Đã gửi. Thông báo sẽ hiện trong vài giây.");
  }

  return (
    <section className="card-soft w-full p-5 sm:p-6 space-y-3.5" aria-labelledby="push-title">
      <h2 id="push-title" className="flex items-center gap-2 text-lg font-extrabold text-[#163242]">
        {state === "on" ? <BellRing className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
        Thông báo trên điện thoại
      </h2>
      <p className="text-sm text-[#355464] leading-relaxed">{STATE_TEXT[state]}</p>

      {error && <p className="text-xs font-bold text-red-600">{error}</p>}
      {testMsg && <p className="text-xs font-bold text-[#355464]">{testMsg}</p>}

      <div className="flex flex-wrap gap-2">
        {state === "off" && (
          <button
            type="button"
            onClick={turnOn}
            disabled={busy}
            className="btn-tangerine inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-extrabold cursor-pointer"
          >
            <Bell className="h-4 w-4" />
            {busy ? "Đang bật…" : "Bật thông báo"}
          </button>
        )}
        {state === "on" && (
          <>
            <button
              type="button"
              onClick={sendTest}
              className="btn-tangerine rounded-full px-5 py-2 text-xs font-extrabold cursor-pointer"
            >
              Gửi thử một thông báo
            </button>
            <button
              type="button"
              onClick={turnOff}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#dce8f8] bg-white px-4 py-2 text-xs font-bold text-[#4b6584] hover:border-[#10243f] hover:text-[#10243f] transition cursor-pointer"
            >
              <BellOff className="h-4 w-4" />
              Tắt trên máy này
            </button>
          </>
        )}
        {state !== "loading" && (
          <Link
            href="/cai-app"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#dce8f8] bg-white px-4 py-2 text-xs font-bold text-[#10243f] hover:border-[#256fe5] transition"
          >
            <Smartphone className="h-4 w-4" />
            Xem hướng dẫn cài app
          </Link>
        )}
      </div>
    </section>
  );
}

const DISMISS_KEY = "dat-push-banner-dismissed";

/** Small prompt on home pages; hides itself once notifications are on or dismissed. */
export function PushPromptBanner() {
  const { state, busy, error, turnOn } = usePushState();
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    const until = Number(localStorage.getItem(DISMISS_KEY) || 0);
    setDismissed(until > Date.now());
  }, []);

  function dismiss() {
    // Ask again in a week, not never: students often say "later".
    localStorage.setItem(DISMISS_KEY, String(Date.now() + 7 * 24 * 3600 * 1000));
    setDismissed(true);
  }

  if (dismissed) return null;
  if (state !== "off" && state !== "ios-needs-install") return null;

  return (
    <div
      role="region"
      aria-label="Bật thông báo"
      className="flex items-start gap-3 rounded-2xl border border-[#cfe0fb] bg-[#f3f8ff] p-4"
    >
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#256fe5] border border-[#dce8f8]">
        <Bell className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-extrabold text-[#10243f]">
          {state === "off" ? "Nhận thông báo trên điện thoại" : "Cài app để nhận thông báo"}
        </p>
        <p className="mt-0.5 text-sm text-[#355464]">
          {state === "off"
            ? "Tin nhắn của thầy cô, bài tập mới và nhắc hạn nộp sẽ hiện ngay trên màn hình khóa."
            : "Trên iPhone, thêm app vào Màn hình chính rồi mở từ biểu tượng đó để bật thông báo."}
        </p>
        {error && <p className="mt-1 text-xs font-bold text-red-600">{error}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {state === "off" ? (
            <button
              type="button"
              onClick={turnOn}
              disabled={busy}
              className="btn-tangerine rounded-full px-5 py-2 text-xs font-extrabold cursor-pointer"
            >
              {busy ? "Đang bật…" : "Bật thông báo"}
            </button>
          ) : (
            <Link
              href="/cai-app"
              className="btn-tangerine inline-flex items-center rounded-full px-5 py-2 text-xs font-extrabold"
            >
              Xem cách cài
            </Link>
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Để sau"
        title="Để sau"
        className="-m-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#4b6584] hover:bg-white hover:text-[#10243f] cursor-pointer"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
