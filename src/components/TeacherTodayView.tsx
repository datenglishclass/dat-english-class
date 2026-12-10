"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AlarmClock,
  Bell,
  Check,
  ChevronRight,
  ClipboardCheck,
  MessageCircle,
  RotateCcw,
  Sun,
} from "lucide-react";
import { askConfirm } from "@/components/ConfirmDialog";

type Item = {
  saId: string;
  status: string;
  studentId: string;
  studentName: string;
  studentColor: string;
  classId: string;
  className: string;
  title: string;
  skill: string;
  due: string | null;
  submittedAt: string | null;
};

type TodayData = {
  today: string;
  waiting: Item[];
  late: Item[];
  dueToday: Item[];
  unread: number;
};

const TZ = "Asia/Ho_Chi_Minh";
const DAY = 86_400_000;

function useToday() {
  const [data, setData] = useState<TodayData | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/teacher/today", { cache: "no-store" });
      if (!res.ok) throw new Error();
      setData(await res.json());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    load();
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);
  return { data, failed, reload: load };
}

/** Whole days between two YYYY-MM-DD calendar days. */
function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);
}

function formatDue(day: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return day;
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 5));
  const weekday = new Intl.DateTimeFormat("vi-VN", { timeZone: TZ, weekday: "long" }).format(date);
  return `${weekday.toLowerCase()} ${m[3]}/${m[2]}`;
}

function formatToday(day: string): string {
  const s = formatDue(day);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function submittedAgo(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (mins < 60) return mins <= 1 ? "vừa nộp" : `nộp ${mins} phút trước`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `nộp ${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "nộp hôm qua" : `nộp ${days} ngày trước`;
}

function waitingDays(iso: string | null): number {
  return iso ? Math.floor((Date.now() - Date.parse(iso)) / DAY) : 0;
}

const SKILL: Record<string, string> = { writing: "Writing", speaking: "Speaking" };

function Avatar({ name, color }: { name: string; color: string }) {
  return (
    <span
      aria-hidden="true"
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-base font-bold text-white"
      style={{ backgroundColor: color || "#256fe5" }}
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

function Section({
  id,
  icon,
  title,
  count,
  hint,
  children,
}: {
  id: string;
  icon: React.ReactNode;
  title: string;
  count: number;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="card-soft overflow-hidden p-0 scroll-mt-40">
      <header className="flex items-center gap-2.5 border-b border-[#e5eefb] px-4 py-3 sm:px-5">
        {icon}
        <h2 id={`${id}-title`} className="text-base font-extrabold text-[#10243f]">
          {title}
        </h2>
        <span className="rounded-full bg-[#eef5ff] px-2 py-0.5 text-[13px] font-bold text-[#1d5ec9]">
          {count}
        </span>
        {hint && <span className="ml-auto hidden text-[13px] text-[#5c7494] sm:inline">{hint}</span>}
      </header>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-4 py-5 text-sm text-[#4b6584] sm:px-5">{children}</p>;
}

/* ---------- reminder button ---------- */

function RemindButton({ item, today }: { item: Item; today: string }) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const revision = item.status === "revision_requested";
  const body = item.due
    ? `Em nhớ nộp ${revision ? "bản sửa bài" : "bài"} "${item.title}" nhé, hạn là ${formatDue(item.due)}${
        item.due < today ? " (đã qua)" : " (hôm nay)"
      }. Có gì vướng thì nhắn thầy cô.`
    : `Em nhớ nộp bài "${item.title}" nhé.`;

  async function send() {
    const ok = await askConfirm({
      title: `Nhắc ${item.studentName}?`,
      message: `Em sẽ nhận tin nhắn này (kèm thông báo nếu đã bật):\n\n${body}`,
      confirmLabel: "Gửi nhắc",
    });
    if (!ok) return;
    setState("sending");
    const res = await fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ classId: item.classId, thread: item.studentId, body }),
    }).catch(() => null);
    setState(res?.ok ? "sent" : "error");
  }

  if (state === "sent") {
    return (
      <span className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-[#e8f7ef] px-3 text-[13px] font-bold text-[#1d7a4b]">
        <Check className="h-4 w-4" /> Đã nhắc
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={send}
      disabled={state === "sending"}
      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-[#dce8f8] bg-white px-3 text-[13px] font-bold text-[#10243f] hover:bg-[#eef5ff] cursor-pointer disabled:opacity-60"
    >
      <Bell className="h-4 w-4 text-[#256fe5]" />
      {state === "sending" ? "Đang gửi…" : state === "error" ? "Thử lại" : "Nhắc"}
    </button>
  );
}

/* ---------- page ---------- */

export function TeacherTodayView() {
  const { data, failed, reload } = useToday();

  if (!data) {
    return (
      <div className="card-soft p-8 text-center text-sm text-[#4b6584]">
        {failed ? (
          <>
            Không tải được.{" "}
            <button type="button" onClick={reload} className="font-bold text-[#1d5ec9] underline cursor-pointer">
              Thử lại
            </button>
          </>
        ) : (
          "Đang tải việc hôm nay…"
        )}
      </div>
    );
  }

  const fresh = data.waiting.filter((w) => w.status === "pending_feedback");
  const rechecks = data.waiting.filter((w) => w.status === "pending_recheck");
  const allClear =
    data.waiting.length === 0 && data.late.length === 0 && data.dueToday.length === 0 && data.unread === 0;

  const tiles = [
    { href: "#cho-cham", label: "Bài chờ chấm", value: fresh.length, tone: "text-[#1d5ec9]" },
    { href: "#ban-sua", label: "Bản sửa chờ xem", value: rechecks.length, tone: "text-[#7a4dd8]" },
    { href: "#qua-han", label: "Bài quá hạn", value: data.late.length, tone: "text-[#c2410c]" },
    { href: "/teacher/messages", label: "Tin chưa đọc", value: data.unread, tone: "text-[#10243f]" },
  ];

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-bold text-[#5c7494]">{formatToday(data.today)}</p>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#10243f]">Việc hôm nay</h1>
      </div>

      <nav aria-label="Tóm tắt" className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {tiles.map((t) => (
          <Link
            key={t.label}
            href={t.href}
            className="card-soft flex flex-col gap-0.5 px-4 py-3 no-underline hover:border-[#b9d3f5]"
          >
            <span className={`text-2xl font-extrabold tabular-nums ${t.value ? t.tone : "text-[#9fb6d3]"}`}>
              {t.value}
            </span>
            <span className="text-[13px] font-bold text-[#4b6584]">{t.label}</span>
          </Link>
        ))}
      </nav>

      {allClear && (
        <div className="card-soft flex items-center gap-3 p-5">
          <Sun className="h-6 w-6 shrink-0 text-[#f5a623]" />
          <p className="text-sm text-[#10243f]">
            Không còn việc gì đang chờ. Bài nộp đã chấm hết, không em nào trễ hạn.
          </p>
        </div>
      )}

      <Section
        id="cho-cham"
        icon={<ClipboardCheck className="h-5 w-5 text-[#256fe5]" />}
        title="Chờ chấm"
        count={fresh.length}
        hint="Bài nộp lâu nhất ở trên cùng"
      >
        {fresh.length === 0 ? <Empty>Không có bài nào chờ chấm.</Empty> : <WorkList items={fresh} />}
      </Section>

      <Section
        id="ban-sua"
        icon={<RotateCcw className="h-5 w-5 text-[#7a4dd8]" />}
        title="Bản sửa chờ xem lại"
        count={rechecks.length}
      >
        {rechecks.length === 0 ? <Empty>Không có bản sửa nào chờ xem.</Empty> : <WorkList items={rechecks} />}
      </Section>

      <Section
        id="han-hom-nay"
        icon={<AlarmClock className="h-5 w-5 text-[#f5a623]" />}
        title="Hạn hôm nay, chưa nộp"
        count={data.dueToday.length}
      >
        {data.dueToday.length === 0 ? (
          <Empty>Không có bài nào hết hạn hôm nay mà còn thiếu.</Empty>
        ) : (
          <LateList items={data.dueToday} today={data.today} />
        )}
      </Section>

      <Section
        id="qua-han"
        icon={<AlarmClock className="h-5 w-5 text-[#c2410c]" />}
        title="Quá hạn"
        count={data.late.length}
        hint="Trong 30 ngày gần đây"
      >
        {data.late.length === 0 ? (
          <Empty>Không em nào trễ hạn.</Empty>
        ) : (
          <LateList items={data.late} today={data.today} />
        )}
      </Section>

      {data.unread > 0 && (
        <Link
          href="/teacher/messages"
          className="card-soft flex items-center gap-3 px-4 py-3.5 no-underline hover:border-[#b9d3f5] sm:px-5"
        >
          <MessageCircle className="h-5 w-5 text-[#256fe5]" />
          <span className="flex-1 text-sm font-bold text-[#10243f]">
            {data.unread} tin nhắn của học sinh chưa đọc
          </span>
          <ChevronRight className="h-5 w-5 text-[#5c7494]" />
        </Link>
      )}
    </div>
  );
}

function WorkList({ items }: { items: Item[] }) {
  return (
    <ul className="divide-y divide-[#eef3fb]">
      {items.map((w) => {
        const days = waitingDays(w.submittedAt);
        return (
          <li key={w.saId}>
            <Link
              href={`/teacher/grading/${encodeURIComponent(w.saId)}`}
              className="flex items-center gap-3 px-4 py-3 no-underline hover:bg-[#f8fbff] sm:px-5"
            >
              <Avatar name={w.studentName} color={w.studentColor} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-extrabold text-[#10243f]">{w.title}</span>
                <span className="block truncate text-[13px] text-[#4b6584]">
                  {w.studentName} · {w.className}
                </span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[#5c7494]">
                  {SKILL[w.skill] && <span className="font-bold">{SKILL[w.skill]}</span>}
                  {w.submittedAt && <span>{submittedAgo(w.submittedAt)}</span>}
                  {days >= 3 && (
                    <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-px font-bold text-amber-800">
                      chờ {days} ngày
                    </span>
                  )}
                </span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-[#9fb6d3]" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function LateList({ items, today }: { items: Item[]; today: string }) {
  return (
    <ul className="divide-y divide-[#eef3fb]">
      {items.map((w) => {
        const late = w.due ? daysBetween(w.due, today) : 0;
        return (
          <li key={w.saId} className="flex items-center gap-3 px-4 py-3 sm:px-5">
            <Avatar name={w.studentName} color={w.studentColor} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-extrabold text-[#10243f]">{w.studentName}</span>
              <span className="block truncate text-[13px] text-[#4b6584]">
                {w.status === "revision_requested" ? "Chưa nộp bản sửa: " : ""}
                {w.title} · {w.className}
              </span>
              {late > 0 && (
                <span className="mt-0.5 block text-[12px] font-bold text-[#c2410c]">
                  Trễ {late} ngày · hạn {w.due ? `${w.due.slice(8, 10)}/${w.due.slice(5, 7)}` : ""}
                </span>
              )}
            </span>
            <RemindButton item={w} today={today} />
          </li>
        );
      })}
    </ul>
  );
}

/** One-line nudge on the teacher's home page; hidden when there is nothing to do. */
export function TodaySummary() {
  const { data } = useToday();
  if (!data) return null;
  const parts: string[] = [];
  if (data.waiting.length) parts.push(`${data.waiting.length} bài chờ chấm`);
  if (data.dueToday.length) parts.push(`${data.dueToday.length} bài hạn hôm nay còn thiếu`);
  if (data.late.length) parts.push(`${data.late.length} bài quá hạn`);
  if (data.unread) parts.push(`${data.unread} tin chưa đọc`);
  if (!parts.length) return null;
  return (
    <Link
      href="/teacher/today"
      className="card-soft flex items-center gap-3 px-4 py-3 no-underline hover:border-[#b9d3f5] sm:px-5"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#fff4e0] text-[#c26a00]">
        <Sun className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-extrabold text-[#10243f]">Việc hôm nay</span>
        <span className="block text-[13px] text-[#4b6584]">{parts.join(" · ")}</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-[#5c7494]" />
    </Link>
  );
}
