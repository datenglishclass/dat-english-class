"use client";

import { useEffect, useState } from "react";
import { DatabaseBackup } from "lucide-react";

function label(key: string): string {
  const m = key.match(/backup-(\d{4})-(\d{2})-(\d{2})T(\d{2})-(\d{2})/);
  if (!m) return key;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
  return d.toLocaleString("vi-VN", { dateStyle: "full", timeStyle: "short" });
}

/** Main teacher only: weekly backups list, back up now, download. */
export function BackupPanel() {
  const [keys, setKeys] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function load() {
    const res = await fetch("/api/backups");
    if (res.ok) setKeys((await res.json()).backups);
  }
  useEffect(() => {
    load();
  }, []);

  async function backupNow() {
    setBusy(true);
    setMessage("");
    const res = await fetch("/api/backups", { method: "POST" });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMessage(json.error || "Không sao lưu được.");
      return;
    }
    const total = Object.values(json.rows as Record<string, number>).reduce((a, b) => a + b, 0);
    setMessage(`Đã sao lưu ${total} dòng dữ liệu (${Math.ceil(json.bytes / 1024)} KB).`);
    load();
  }

  return (
    <section className="card-soft w-full p-5 sm:p-6 space-y-4">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#163242]">
          <DatabaseBackup className="h-5 w-5" />
          Sao lưu dữ liệu
        </h2>
        <p className="mt-1 text-xs text-[#5c7494]">
          Web tự sao lưu mỗi Chủ nhật (lớp, học sinh, bài tập, bài nộp, feedback) và giữ 12 bản
          gần nhất. File ghi âm và file Word nằm sẵn trên Cloudflare R2. Lỡ xóa nhầm thì báo để
          khôi phục từ bản sao lưu.
        </p>
      </div>

      {keys === null ? (
        <p className="text-sm text-[#5c7494]">Đang tải…</p>
      ) : keys.length === 0 ? (
        <p className="text-sm text-[#5c7494]">Chưa có bản sao lưu nào.</p>
      ) : (
        <ul className="divide-y divide-[#e3edf7] rounded-2xl border border-[#e3edf7] bg-white">
          {keys.map((k) => (
            <li key={k} className="flex items-center justify-between gap-2 px-4 py-2.5">
              <span className="text-sm text-[#10243f]">{label(k)}</span>
              <a
                href={`/api/backups?download=${encodeURIComponent(k)}`}
                className="rounded-full border border-[#d6e6fb] px-3 py-1 text-xs font-bold text-[#256fe5] hover:bg-[#eef5ff]"
              >
                Tải về
              </a>
            </li>
          ))}
        </ul>
      )}

      {message && <p className="text-sm font-semibold text-[#14532d]">{message}</p>}
      <button
        type="button"
        onClick={backupNow}
        disabled={busy}
        className="btn-tangerine rounded-full px-5 py-2 text-sm font-extrabold disabled:opacity-60 cursor-pointer"
      >
        {busy ? "Đang sao lưu…" : "Sao lưu ngay"}
      </button>
    </section>
  );
}
