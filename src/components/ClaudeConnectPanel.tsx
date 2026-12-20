"use client";

import { useEffect, useState } from "react";
import { Bot } from "lucide-react";
import { askConfirm } from "@/components/ConfirmDialog";

type Connection = { id: string; name: string; createdAt: string; lastUsedAt: string };

const when = (iso: string) =>
  new Date(iso).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });

/** Teachers: address of the Claude connector, and the connections already made. */
export function ClaudeConnectPanel() {
  const [url, setUrl] = useState("");
  const [list, setList] = useState<Connection[] | null>(null);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState("");

  async function load() {
    const res = await fetch("/api/mcp-connections");
    if (!res.ok) {
      setMessage("Không tải được danh sách kết nối.");
      return;
    }
    const json = await res.json();
    setUrl(json.url);
    setList(json.connections);
  }
  useEffect(() => {
    load();
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setMessage("Trình duyệt không cho sao chép. Hãy chọn địa chỉ rồi chép tay.");
    }
  }

  async function disconnect(c: Connection) {
    const ok = await askConfirm({
      title: "Ngắt kết nối Claude?",
      message: `${c.name} sẽ không xem hay làm gì được trong lớp nữa. Muốn dùng lại thì kết nối từ đầu.`,
      confirmLabel: "Ngắt kết nối",
    });
    if (!ok) return;
    const res = await fetch(`/api/mcp-connections?id=${encodeURIComponent(c.id)}`, { method: "DELETE" });
    const json = await res.json().catch(() => ({}));
    setMessage(res.ok ? "Đã ngắt kết nối." : json.error || "Không ngắt được kết nối.");
    load();
  }

  return (
    <section className="card-soft w-full p-5 sm:p-6 space-y-4">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#163242]">
          <Bot className="h-5 w-5" />
          Kết nối Claude
        </h2>
        <p className="mt-1 text-xs text-[#5c7494]">
          Để Claude xem bài chờ chấm, soạn nhận xét, giao bài và nhắn học sinh giúp thầy cô. Mở{" "}
          <a
            href="https://claude.ai/customize/connectors"
            target="_blank"
            rel="noreferrer"
            className="font-bold text-[#256fe5] underline"
          >
            trang Connectors của Claude
          </a>
          , chọn Add → Add custom connector, dán địa chỉ dưới đây rồi bấm Cho phép.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 break-all rounded-2xl border border-[#e3edf7] bg-white px-4 py-2.5 text-sm text-[#10243f]">
          {url || "…"}
        </code>
        <button
          type="button"
          onClick={copy}
          disabled={!url}
          className="btn-tangerine min-h-11 rounded-full px-5 py-2 text-sm font-extrabold disabled:opacity-60 cursor-pointer"
        >
          {copied ? "Đã chép" : "Sao chép"}
        </button>
      </div>

      {list && list.length > 0 && (
        <ul className="divide-y divide-[#e3edf7] rounded-2xl border border-[#e3edf7] bg-white">
          {list.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <span className="min-w-0 text-sm text-[#10243f]">
                <span className="block font-bold">{c.name}</span>
                <span className="block text-xs text-[#5c7494]">
                  Kết nối {when(c.createdAt)} · dùng gần nhất {when(c.lastUsedAt)}
                </span>
              </span>
              <button
                type="button"
                onClick={() => disconnect(c)}
                className="shrink-0 rounded-full border border-[#d6e6fb] px-3 py-1.5 text-xs font-bold text-[#b42318] hover:bg-[#fff1f0] cursor-pointer"
              >
                Ngắt
              </button>
            </li>
          ))}
        </ul>
      )}
      {message && (
        <p role="status" className="text-sm font-semibold text-[#163242]">
          {message}
        </p>
      )}
    </section>
  );
}
