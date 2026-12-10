"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  ChevronLeft,
  Download,
  FileText,
  Megaphone,
  MessageCircle,
  Paperclip,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { askConfirm } from "@/components/ConfirmDialog";
import { PushPromptBanner } from "@/components/PushControls";

type Message = {
  id: string;
  class_id: string;
  student_id: string | null;
  sender_id: string;
  sender_name: string;
  sender_role: "teacher" | "student";
  sender_color: string;
  body: string;
  created_at: string;
  file_name: string | null;
  file_mime: string | null;
  file_size: number | null;
};

type ClassItem = { id: string; name: string; unread: number };

type StudentThread = {
  id: string;
  name: string;
  avatarColor: string;
  lastBody: string | null;
  lastAt: string | null;
  lastFromStudent: boolean;
  unread: number;
};

const POLL_MS = 15_000;
const TZ = "Asia/Ho_Chi_Minh";

/* ---------- small helpers ---------- */

function dayKey(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(iso));
}

function formatDay(iso: string): string {
  const key = dayKey(iso);
  const today = dayKey(new Date().toISOString());
  const yesterday = dayKey(new Date(Date.now() - 86_400_000).toISOString());
  if (key === today) return "Hôm nay";
  if (key === yesterday) return "Hôm qua";
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: TZ,
    weekday: "long",
    day: "numeric",
    month: "numeric",
  }).format(new Date(iso));
}

function formatTime(iso: string): string {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

function formatShort(iso: string): string {
  return dayKey(iso) === dayKey(new Date().toISOString())
    ? formatTime(iso)
    : new Intl.DateTimeFormat("vi-VN", { timeZone: TZ, day: "2-digit", month: "2-digit" }).format(
        new Date(iso)
      );
}

const URL_RE = /(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g;

function Linkified({ text, light }: { text: string; light: boolean }) {
  const parts = text.split(URL_RE);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <a
            key={i}
            href={part}
            target="_blank"
            rel="noopener noreferrer"
            className={`underline underline-offset-2 break-all ${
              light ? "text-white" : "text-[#1d5ec9]"
            }`}
          >
            {part}
          </a>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        )
      )}
    </>
  );
}

function Avatar({ name, color, size = 36 }: { name: string; color: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-full font-bold text-white"
      style={{ backgroundColor: color || "#256fe5", width: size, height: size, fontSize: size * 0.4 }}
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

function useVisiblePolling(fn: () => void, ms: number) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") ref.current();
    };
    const id = window.setInterval(tick, ms);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [ms]);
}

/** fetch that resolves to null instead of throwing when the phone is offline. */
async function safeFetch(url: string): Promise<Response | null> {
  try {
    return await fetch(url, { cache: "no-store" });
  } catch {
    return null;
  }
}

/** Tell the header badge to refresh after reading or sending. */
function pingUnread() {
  window.dispatchEvent(new Event("dat:unread-changed"));
}

/* ---------- attachments ---------- */

const INLINE_IMAGES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const FILE_ACCEPT =
  "image/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.mp3,.m4a,.wav,.webm,audio/*";

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

/** Phone photos are often 4–8MB; shrink big ones before sending. */
async function shrinkImage(file: File): Promise<File> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return file;
  if (file.size < 1.5 * 1024 * 1024) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.85));
    if (!blob || blob.size >= file.size) return file;
    const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
    return new File([blob], name, { type: "image/jpeg" });
  } catch {
    return file;
  }
}

/** Puts the file in storage and returns the ticket to send with the message. */
async function uploadMessageFile(classId: string, thread: string | undefined, file: File): Promise<string> {
  let res: Response;
  try {
    res = await fetch("/api/messages/upload-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ classId, thread, fileName: file.name, mimeType: file.type, size: file.size }),
    });
  } catch {
    throw new Error("Mất kết nối mạng. Tệp chưa được gửi, thử lại nhé.");
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || "Không chuẩn bị được tệp để gửi.");

  if (json.mode === "direct") {
    const put = await fetch(json.signedUrl, {
      method: "PUT",
      headers: { "Content-Type": json.contentType, "x-upsert": "false" },
      body: file,
    }).catch(() => null);
    if (!put?.ok) throw new Error("Tải tệp lên không được, kiểm tra mạng rồi thử lại.");
    return json.ticket;
  }

  const fd = new FormData();
  fd.append("classId", classId);
  if (thread) fd.append("thread", thread);
  fd.append("file", file);
  const up = await fetch("/api/messages/upload", { method: "POST", body: fd }).catch(() => null);
  const upJson = await up?.json().catch(() => ({}));
  if (!up?.ok) throw new Error(upJson?.error || "Tải tệp lên không được, thử lại.");
  return upJson.ticket;
}

function Attachment({ m, mine, onLoad }: { m: Message; mine: boolean; onLoad?: () => void }) {
  const href = `/api/messages/files/${encodeURIComponent(m.id)}`;
  if (m.file_mime && INLINE_IMAGES.includes(m.file_mime)) {
    return (
      <a href={href} target="_blank" rel="noopener" className="block" aria-label={`Mở ảnh ${m.file_name ?? ""}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={href}
          alt={m.file_name ?? "Ảnh"}
          loading="lazy"
          onLoad={onLoad}
          className="max-h-72 w-auto max-w-full rounded-xl border border-[#dce8f8] bg-[#eef5ff] object-contain"
        />
      </a>
    );
  }
  return (
    <a
      href={`${href}?download=1`}
      className={`flex min-w-0 items-center gap-2.5 rounded-xl px-3 py-2.5 no-underline ${
        mine ? "bg-white/10 text-white hover:bg-white/15" : "bg-[#f3f8ff] text-[#10243f] hover:bg-[#e8f1ff]"
      }`}
    >
      <FileText className="h-5 w-5 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold">{m.file_name}</span>
        {m.file_size != null && (
          <span className={`block text-[12px] ${mine ? "text-white/80" : "text-[#5c7494]"}`}>
            {formatSize(m.file_size)}
          </span>
        )}
      </span>
      <Download className="h-4 w-4 shrink-0" aria-label="Tải về" />
    </a>
  );
}

/* ---------- conversation ---------- */

function Conversation({
  messages,
  meId,
  showClassLabel,
  emptyText,
  onDelete,
}: {
  messages: Message[] | null;
  meId: string;
  showClassLabel: boolean;
  emptyText: string;
  onDelete: (m: Message) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const lastId = messages?.[messages.length - 1]?.id;

  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
    atBottom.current = true;
  }, [lastId]);

  // Pictures arrive after the text; keep the newest message in view if the reader was there.
  const keepAtBottom = useCallback(() => {
    const el = scroller.current;
    if (el && atBottom.current) el.scrollTop = el.scrollHeight;
  }, []);

  return (
    <div
      ref={scroller}
      onScroll={(e) => {
        const el = e.currentTarget;
        atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
      }}
      className="flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-5 space-y-1"
      aria-live="polite"
    >
      {messages === null ? (
        <p className="py-10 text-center text-sm text-[#5c7494]">Đang tải tin nhắn…</p>
      ) : messages.length === 0 ? (
        <div className="flex h-full flex-col items-center justify-center gap-2 py-10 text-center">
          <MessageCircle className="h-9 w-9 text-[#9fb6d3]" />
          <p className="max-w-xs text-sm text-[#4b6584]">{emptyText}</p>
        </div>
      ) : (
        messages.map((m, i) => {
          const mine = m.sender_id === meId;
          const prev = messages[i - 1];
          const newDay = !prev || dayKey(prev.created_at) !== dayKey(m.created_at);
          const grouped =
            !newDay &&
            prev.sender_id === m.sender_id &&
            (prev.student_id === null) === (m.student_id === null);
          const toClass = showClassLabel && m.student_id === null;
          return (
            <Fragment key={m.id}>
              {newDay && (
                <p className="pb-1 pt-3 text-center text-[12px] font-bold text-[#5c7494] first:pt-0">
                  {formatDay(m.created_at)}
                </p>
              )}
              <div
                className={`group flex items-end gap-2 ${mine ? "justify-end" : "justify-start"} ${
                  grouped ? "pt-0.5" : "pt-2"
                }`}
              >
                {!mine && (
                  <span className="w-8 shrink-0">
                    {!grouped && <Avatar name={m.sender_name} color={m.sender_color} size={32} />}
                  </span>
                )}
                {mine && (
                  <button
                    type="button"
                    onClick={() => onDelete(m)}
                    title="Thu hồi tin này"
                    aria-label="Thu hồi tin này"
                    className="mb-1 flex h-8 w-8 items-center justify-center rounded-full text-[#5c7494] opacity-60 hover:bg-[#eef5ff] hover:text-red-600 hover:opacity-100 focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
                <div className={`max-w-[82%] sm:max-w-[70%] ${mine ? "items-end" : "items-start"} flex flex-col`}>
                  {!grouped && !mine && (
                    <span className="mb-0.5 px-1 text-[12px] font-bold text-[#4b6584]">
                      {m.sender_name}
                    </span>
                  )}
                  {toClass && !grouped && (
                    <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[12px] font-bold text-amber-800">
                      <Megaphone className="h-3 w-3" /> Gửi cả lớp
                    </span>
                  )}
                  {m.file_name && m.file_mime && INLINE_IMAGES.includes(m.file_mime) && (
                    <div className={m.body ? "mb-1" : undefined}>
                      <Attachment m={m} mine={mine} onLoad={keepAtBottom} />
                    </div>
                  )}
                  {(m.body || (m.file_name && !INLINE_IMAGES.includes(m.file_mime ?? ""))) && (
                    <div
                      className={`max-w-full whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-[15px] leading-relaxed ${
                        mine
                          ? "bg-[#10243f] text-white rounded-br-md"
                          : toClass
                          ? "bg-amber-50 text-[#10243f] border border-amber-200 rounded-bl-md"
                          : "bg-white text-[#10243f] border border-[#dce8f8] rounded-bl-md"
                      } ${m.file_name && !INLINE_IMAGES.includes(m.file_mime ?? "") ? "space-y-1.5 px-2 py-2" : ""}`}
                    >
                      {m.file_name && !INLINE_IMAGES.includes(m.file_mime ?? "") && (
                        <Attachment m={m} mine={mine} />
                      )}
                      {m.body && (
                        <p className={m.file_name ? "px-1.5" : undefined}>
                          <Linkified text={m.body} light={mine} />
                        </p>
                      )}
                    </div>
                  )}
                  <span className="mt-0.5 px-1 text-[12px] text-[#5c7494]">
                    {formatTime(m.created_at)}
                  </span>
                </div>
              </div>
            </Fragment>
          );
        })
      )}
    </div>
  );
}

function Composer({
  placeholder,
  onSend,
  disabled,
}: {
  placeholder: string;
  onSend: (body: string, file: File | null) => Promise<boolean>;
  disabled?: boolean;
}) {
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [fileError, setFileError] = useState("");
  const [sending, setSending] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  useEffect(() => {
    if (!file || !file.type.startsWith("image/")) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function choose(f: File | null | undefined) {
    setFileError("");
    if (!f) return;
    const ready = await shrinkImage(f);
    if (ready.size > MAX_FILE_BYTES) {
      setFileError("Tệp lớn hơn 25MB, không gửi được.");
      return;
    }
    setFile(ready);
  }

  async function submit() {
    const body = text.trim();
    if ((!body && !file) || sending) return;
    setSending(true);
    const ok = await onSend(body, file);
    setSending(false);
    if (ok) {
      setText("");
      setFile(null);
      area.current?.focus();
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="border-t border-[#e5eefb] bg-[#f8fbff] p-2.5 sm:p-3"
    >
      {(file || fileError) && (
        <div className="mb-2 flex items-center gap-2.5 rounded-2xl border border-[#dce8f8] bg-white p-2">
          {file && preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
          ) : file ? (
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-[#eef5ff] text-[#256fe5]">
              <FileText className="h-5 w-5" />
            </span>
          ) : null}
          <span className="min-w-0 flex-1">
            {file && (
              <>
                <span className="block truncate text-sm font-bold text-[#10243f]">{file.name}</span>
                <span className="block text-[12px] text-[#5c7494]">
                  {sending ? "Đang gửi…" : formatSize(file.size)}
                </span>
              </>
            )}
            {fileError && <span className="block text-[13px] font-bold text-red-600">{fileError}</span>}
          </span>
          <button
            type="button"
            onClick={() => {
              setFile(null);
              setFileError("");
            }}
            disabled={sending}
            aria-label="Bỏ tệp đính kèm"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#4b6584] hover:bg-[#eef5ff] cursor-pointer disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      <div className="flex items-end gap-2">
        <input
          ref={picker}
          type="file"
          accept={FILE_ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            choose(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => picker.current?.click()}
          disabled={disabled || sending}
          aria-label="Đính kèm ảnh hoặc tệp"
          title="Đính kèm ảnh hoặc tệp"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#dce8f8] bg-white text-[#355464] hover:bg-[#eef5ff] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Paperclip className="h-5 w-5" />
        </button>
        <label className="sr-only" htmlFor="message-input">
          {placeholder}
        </label>
        <textarea
          id="message-input"
          ref={area}
          rows={1}
          value={text}
          maxLength={2000}
          disabled={disabled}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => {
            const pasted = e.clipboardData.files?.[0];
            if (pasted && pasted.type.startsWith("image/")) {
              e.preventDefault();
              choose(pasted);
            }
          }}
          onKeyDown={(e) => {
            // Enter sends on a keyboard; on phones Enter adds a line and the button sends.
            const fine = window.matchMedia("(pointer: fine)").matches;
            if (e.key === "Enter" && !e.shiftKey && fine && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder={placeholder}
          className="pill-input min-h-11 min-w-0 flex-1 resize-none rounded-2xl px-3.5 py-2.5 text-[15px] leading-snug"
        />
        <button
          type="submit"
          disabled={disabled || sending || (!text.trim() && !file)}
          aria-label="Gửi"
          className="btn-tangerine flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-extrabold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Send className="h-4 w-4" />
          <span className="hidden sm:inline">{sending ? "Đang gửi…" : "Gửi"}</span>
        </button>
      </div>
    </form>
  );
}

async function postMessage(
  payload: { classId: string; thread?: string; body: string },
  file: File | null
): Promise<{ message?: Message; error?: string }> {
  let ticket: string | undefined;
  if (file) {
    try {
      ticket = await uploadMessageFile(payload.classId, payload.thread, file);
    } catch (e) {
      return { error: e instanceof Error ? e.message : "Không gửi được tệp." };
    }
  }
  let res: Response;
  try {
    res = await fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, file: ticket }),
    });
  } catch {
    return { error: "Mất kết nối mạng. Tin chưa được gửi, thử lại nhé." };
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { error: data.error || "Không gửi được, thử lại." };
  return { message: data.message };
}

async function deleteMessage(m: Message): Promise<boolean> {
  const ok = await askConfirm({
    title: "Thu hồi tin nhắn này?",
    message: "Tin sẽ biến mất ở cả hai phía. Thông báo đã hiện trên điện thoại người nhận thì không gỡ được.",
    confirmLabel: "Thu hồi",
    tone: "danger",
  });
  if (!ok) return false;
  const res = await fetch(`/api/messages/${encodeURIComponent(m.id)}`, { method: "DELETE" }).catch(
    () => null
  );
  return Boolean(res?.ok);
}

const PANEL =
  "card-soft flex flex-col overflow-hidden p-0 h-[calc(100dvh-12.5rem)] min-h-[22rem] sm:h-[calc(100dvh-11rem)]";

/* ---------- student ---------- */

export function StudentMessagesView({ meId }: { meId: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const [classes, setClasses] = useState<ClassItem[] | null>(null);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [error, setError] = useState("");
  const classId = params.get("class") || classes?.[0]?.id || "";

  const loadClasses = useCallback(async () => {
    const res = await safeFetch("/api/messages/threads");
    if (res?.ok) setClasses((await res.json()).classes);
  }, []);

  const loadMessages = useCallback(async () => {
    if (!classId) return;
    const res = await safeFetch(`/api/messages?classId=${encodeURIComponent(classId)}`);
    if (res?.ok) {
      setMessages((await res.json()).messages);
      pingUnread();
    }
  }, [classId]);

  useEffect(() => {
    loadClasses();
  }, [loadClasses]);
  useEffect(() => {
    setMessages(null);
    loadMessages();
  }, [loadMessages]);
  useVisiblePolling(() => {
    loadMessages();
    loadClasses();
  }, POLL_MS);

  const current = classes?.find((c) => c.id === classId);

  return (
    <div className="space-y-3">
      <PushPromptBanner />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-extrabold tracking-tight text-[#10243f]">Tin nhắn</h1>
        {classes && classes.length > 1 && (
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Chọn lớp">
            {classes.map((c) => (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={c.id === classId}
                onClick={() => router.replace(`/student/messages?class=${encodeURIComponent(c.id)}`)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold border cursor-pointer ${
                  c.id === classId
                    ? "bg-[#10243f] text-white border-[#10243f]"
                    : "bg-white text-[#4b6584] border-[#dce8f8]"
                }`}
              >
                {c.name}
                {c.unread > 0 && c.id !== classId && (
                  <span className="ml-1.5 rounded-full bg-red-600 px-1.5 text-[12px] text-white">
                    {c.unread}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {classes && classes.length === 0 ? (
        <div className="card-soft p-8 text-center text-sm text-[#4b6584]">
          Bạn chưa ở lớp nào nên chưa có tin nhắn.
        </div>
      ) : (
        <section className={PANEL} aria-label="Cuộc trò chuyện với thầy cô">
          <header className="flex items-center gap-3 border-b border-[#e5eefb] px-4 py-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#eef5ff] text-[#256fe5]">
              <MessageCircle className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold text-[#10243f]">
                Thầy cô · {current?.name ?? "Lớp học"}
              </p>
              <p className="text-[12px] text-[#5c7494]">
                Tin bạn gửi chỉ thầy cô đọc được, bạn cùng lớp không thấy.
              </p>
            </div>
          </header>
          <Conversation
            messages={messages}
            meId={meId}
            showClassLabel
            emptyText="Chưa có tin nhắn. Cần hỏi gì về bài tập, bạn cứ nhắn cho thầy cô ở ô bên dưới."
            onDelete={async (m) => {
              if (await deleteMessage(m)) loadMessages();
            }}
          />
          {error && <p className="px-4 pb-1 text-xs font-bold text-red-600">{error}</p>}
          <Composer
            placeholder="Nhắn cho thầy cô…"
            disabled={!classId}
            onSend={async (body, file) => {
              setError("");
              const r = await postMessage({ classId, body }, file);
              if (r.error || !r.message) {
                setError(r.error || "Không gửi được.");
                return false;
              }
              setMessages((list) => [...(list ?? []), r.message!]);
              return true;
            }}
          />
        </section>
      )}
    </div>
  );
}

/* ---------- teacher ---------- */

export function TeacherMessagesView({ meId }: { meId: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const wantedClass = params.get("class");
  const thread = params.get("s"); // "class" | studentId | null (list only, on phones)

  const [data, setData] = useState<{
    classes: ClassItem[];
    classId: string | null;
    announcement: { body: string; created_at: string } | null;
    students: StudentThread[];
  } | null>(null);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [error, setError] = useState("");

  const classId = data?.classId ?? null;

  const go = useCallback(
    (cls: string | null, s: string | null) => {
      const q = new URLSearchParams();
      if (cls) q.set("class", cls);
      if (s) q.set("s", s);
      router.replace(`/teacher/messages${q.size ? `?${q}` : ""}`);
    },
    [router]
  );

  const loadThreads = useCallback(async () => {
    const q = wantedClass ? `?classId=${encodeURIComponent(wantedClass)}` : "";
    const res = await safeFetch(`/api/messages/threads${q}`);
    if (res?.ok) setData(await res.json());
  }, [wantedClass]);

  const loadMessages = useCallback(async () => {
    if (!classId || !thread) return;
    const res = await safeFetch(
      `/api/messages?classId=${encodeURIComponent(classId)}&thread=${encodeURIComponent(thread)}`
    );
    if (!res) return; // offline: keep what is on screen
    if (res.ok) {
      setMessages((await res.json()).messages);
      pingUnread();
    } else {
      setMessages([]);
    }
  }, [classId, thread]);

  useEffect(() => {
    loadThreads();
  }, [loadThreads]);
  useEffect(() => {
    setMessages(null);
    setError("");
    loadMessages().then(() => loadThreads());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadMessages]);
  useVisiblePolling(() => {
    loadThreads();
    loadMessages();
  }, POLL_MS);

  const selectedStudent = data?.students.find((s) => s.id === thread);
  const isClassThread = thread === "class";
  const hasThread = Boolean(thread && (isClassThread || selectedStudent));

  const list = (
    <nav aria-label="Danh sách cuộc trò chuyện" className="flex-1 overflow-y-auto">
      <button
        type="button"
        onClick={() => go(classId, "class")}
        aria-current={isClassThread ? "true" : undefined}
        className={`flex w-full items-center gap-3 border-b border-[#eef3fb] px-4 py-3 text-left cursor-pointer ${
          isClassThread ? "bg-[#eef5ff]" : "hover:bg-[#f8fbff]"
        }`}
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-800">
          <Megaphone className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-extrabold text-[#10243f]">Cả lớp</span>
          <span className="block truncate text-[13px] text-[#4b6584]">
            {data?.announcement?.body ?? "Thông báo gửi đến mọi học sinh trong lớp"}
          </span>
        </span>
      </button>
      {data?.students.length === 0 && (
        <p className="px-4 py-6 text-sm text-[#4b6584]">Lớp này chưa có học sinh.</p>
      )}
      {data?.students.map((s) => (
        <button
          key={s.id}
          type="button"
          onClick={() => go(classId, s.id)}
          aria-current={thread === s.id ? "true" : undefined}
          className={`flex w-full items-center gap-3 border-b border-[#eef3fb] px-4 py-3 text-left cursor-pointer ${
            thread === s.id ? "bg-[#eef5ff]" : "hover:bg-[#f8fbff]"
          }`}
        >
          <Avatar name={s.name} color={s.avatarColor} size={40} />
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline justify-between gap-2">
              <span
                className={`truncate text-sm text-[#10243f] ${s.unread ? "font-extrabold" : "font-bold"}`}
              >
                {s.name}
              </span>
              {s.lastAt && (
                <span className="shrink-0 text-[12px] text-[#5c7494]">{formatShort(s.lastAt)}</span>
              )}
            </span>
            <span className="flex items-center justify-between gap-2">
              <span
                className={`truncate text-[13px] ${
                  s.unread ? "font-bold text-[#10243f]" : "text-[#4b6584]"
                }`}
              >
                {s.lastBody
                  ? `${s.lastFromStudent ? "" : "Bạn: "}${s.lastBody}`
                  : "Chưa nhắn gì"}
              </span>
              {s.unread > 0 && (
                <span className="shrink-0 rounded-full bg-red-600 px-1.5 text-[12px] font-bold text-white">
                  {s.unread}
                </span>
              )}
            </span>
          </span>
        </button>
      ))}
    </nav>
  );

  return (
    <div className="space-y-3">
      <div className={hasThread ? "hidden md:block" : undefined}>
        <PushPromptBanner />
      </div>
      <div
        className={`flex-wrap items-center justify-between gap-2 ${hasThread ? "hidden md:flex" : "flex"}`}
      >
        <h1 className="text-2xl font-extrabold tracking-tight text-[#10243f]">Tin nhắn</h1>
        {data && data.classes.length > 1 && (
          <label className="flex w-full min-w-0 items-center gap-2 text-xs font-bold text-[#355464] sm:w-auto">
            Lớp
            <select
              value={classId ?? ""}
              onChange={(e) => go(e.target.value, null)}
              className="pill-input min-w-0 flex-1 truncate px-3 py-2 text-sm font-semibold sm:max-w-sm"
            >
              {data.classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.unread ? ` (${c.unread} chưa đọc)` : ""}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {data && data.classes.length === 0 ? (
        <div className="card-soft p-8 text-center text-sm text-[#4b6584]">
          Chưa có lớp nào.{" "}
          <Link href="/teacher/classes" className="font-bold text-[#1d5ec9] underline">
            Tạo lớp
          </Link>{" "}
          trước rồi quay lại nhắn tin.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-[20rem_minmax(0,1fr)]">
          <section
            className={`${PANEL} ${hasThread ? "hidden md:flex" : "flex"}`}
            aria-label="Học sinh"
          >
            {data === null ? (
              <p className="p-6 text-sm text-[#5c7494]">Đang tải…</p>
            ) : (
              list
            )}
          </section>

          <section
            className={`${PANEL} ${hasThread ? "flex" : "hidden md:flex"}`}
            aria-label="Cuộc trò chuyện"
          >
            {!hasThread ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
                <MessageCircle className="h-10 w-10 text-[#9fb6d3]" />
                <p className="max-w-xs text-sm text-[#4b6584]">
                  Chọn <strong>Cả lớp</strong> để gửi thông báo chung, hoặc chọn một em để nhắn riêng.
                </p>
              </div>
            ) : (
              <>
                <header className="flex items-center gap-2 border-b border-[#e5eefb] px-2 py-2.5 sm:px-4">
                  <button
                    type="button"
                    onClick={() => go(classId, null)}
                    aria-label="Quay lại danh sách"
                    className="flex h-10 w-10 items-center justify-center rounded-full text-[#10243f] hover:bg-[#eef5ff] md:hidden cursor-pointer"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  {isClassThread ? (
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-100 text-amber-800">
                      <Megaphone className="h-5 w-5" />
                    </span>
                  ) : (
                    selectedStudent && (
                      <Avatar name={selectedStudent.name} color={selectedStudent.avatarColor} />
                    )
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold text-[#10243f]">
                      {isClassThread ? "Cả lớp" : selectedStudent?.name}
                    </p>
                    <p className="truncate text-[12px] text-[#5c7494]">
                      {isClassThread
                        ? `Gửi đến ${data?.students.length ?? 0} học sinh · các em trả lời riêng cho thầy cô`
                        : "Chỉ em này và các thầy cô thấy"}
                    </p>
                  </div>
                </header>
                <Conversation
                  messages={messages}
                  meId={meId}
                  showClassLabel={false}
                  emptyText={
                    isClassThread
                      ? "Chưa có thông báo nào. Tin gửi ở đây sẽ đến mọi học sinh trong lớp."
                      : "Chưa có tin nhắn với em này."
                  }
                  onDelete={async (m) => {
                    if (await deleteMessage(m)) {
                      loadMessages();
                      loadThreads();
                    }
                  }}
                />
                {error && <p className="px-4 pb-1 text-xs font-bold text-red-600">{error}</p>}
                <Composer
                  placeholder={isClassThread ? "Thông báo cho cả lớp…" : "Nhắn riêng cho em…"}
                  onSend={async (body, file) => {
                    if (!classId || !thread) return false;
                    setError("");
                    const r = await postMessage({ classId, thread, body }, file);
                    if (r.error || !r.message) {
                      setError(r.error || "Không gửi được.");
                      return false;
                    }
                    setMessages((l) => [...(l ?? []), r.message!]);
                    loadThreads();
                    return true;
                  }}
                />
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
