"use client";

import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { askConfirm } from "@/components/ConfirmDialog";

type Week = {
  weekNumber: number;
  lessons: Array<{ order_index: number; status: string }>;
};
type Changed = { id: string; status: string; historyLocked: boolean };

/** Marks every lesson up to a chosen week as taught, with one-tap undo. */
export function BulkTaughtBar({
  classId,
  weeks,
  onChanged,
  track = "ws",
}: {
  classId: string;
  weeks: Week[];
  onChanged: () => Promise<void>;
  track?: "ws" | "rl";
}) {
  const [week, setWeek] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ week: number; changed: Changed[] } | null>(null);

  async function post(body: unknown) {
    setBusy(true);
    setError("");
    const res = await fetch(`/api/classes/${classId}/lessons/bulk-taught`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    if (!res?.ok) setError(json?.error || "Chưa lưu được, kiểm tra mạng rồi thử lại.");
    else await onChanged();
    setBusy(false);
    return res?.ok ? json : null;
  }

  async function mark() {
    const n = Number(week);
    const upTo = weeks.filter((w) => w.weekNumber <= n).flatMap((w) => w.lessons);
    const left = upTo.filter((l) => l.status !== "taught").length;
    setDone(null);
    if (!left) {
      setError(`Các buổi đến hết tuần ${n} đều đã đánh dấu rồi.`);
      return;
    }
    setError("");
    const ok = await askConfirm({
      title: `Đánh dấu đã dạy đến hết tuần ${n}?`,
      message: `${left} buổi chưa đánh dấu sẽ chuyển thành "Đã dạy", kể cả buổi đang dạy dở. Ghi chú giữ nguyên, ngày dạy để trống.`,
      confirmLabel: `Đánh dấu ${left} buổi`,
    });
    if (!ok) return;
    const json = await post({ throughOrderIndex: upTo[upTo.length - 1].order_index, track });
    if (json) setDone({ week: n, changed: json.changed });
  }

  async function undo() {
    if (done && (await post({ restore: done.changed }))) setDone(null);
  }

  return (
    <div className="card-soft px-5 py-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <label htmlFor={`bulk-week-${track}`} className="text-sm font-bold text-[#163242]">
          Lớp đã dạy đến hết
        </label>
        <select
          id={`bulk-week-${track}`}
          value={week}
          onChange={(e) => setWeek(e.target.value)}
          className="pill-input min-h-11 px-3 py-2 text-sm font-semibold"
        >
          <option value="">Chọn tuần</option>
          {weeks.map((w) => (
            <option key={w.weekNumber} value={w.weekNumber}>
              Tuần {w.weekNumber}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={mark}
          disabled={!week || busy}
          className="btn-tangerine min-h-11 rounded-full px-5 text-sm font-extrabold cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? "Đang lưu…" : "Đánh dấu đã dạy"}
        </button>
      </div>
      <div aria-live="polite">
        {error && <p className="mt-2 text-sm font-semibold text-red-700">{error}</p>}
        {done && (
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-[#163242]">
            <CheckCircle2 className="h-4 w-4 text-[#0f766e]" />
            Đã đánh dấu {done.changed.length} buổi đến hết tuần {done.week}.
            <button
              type="button"
              onClick={undo}
              disabled={busy}
              className="min-h-9 font-bold text-[#0f766e] underline cursor-pointer"
            >
              Hoàn tác
            </button>
          </p>
        )}
      </div>
    </div>
  );
}
