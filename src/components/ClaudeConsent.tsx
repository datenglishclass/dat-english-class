"use client";

import { useState } from "react";

export function ClaudeConsent({
  query,
  clientName,
  returnHost,
  onThisComputer,
  teacherName,
  teacherEmail,
}: {
  query: Record<string, string>;
  clientName: string;
  returnHost: string;
  onThisComputer: boolean;
  teacherName: string;
  teacherEmail: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function answer(allow: boolean) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/oauth/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ allow, query }),
      });
      const json = await res.json();
      if (res.ok) {
        window.location.assign(json.redirectTo);
        return;
      }
      setError(json.error || "Không kết nối được.");
    } catch {
      setError("Không thể kết nối máy chủ.");
    }
    setBusy(false);
  }

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <h1 className="text-xl font-extrabold text-[#163242]">Cho {clientName} giúp quản lí lớp?</h1>
        <p className="text-sm text-[#5c7494] break-words">
          Claude sẽ làm việc dưới tên {teacherName} ({teacherEmail}).
        </p>
      </div>

      <div className="space-y-3 text-sm text-[#10243f]">
        <div>
          <p className="font-extrabold">Claude được phép</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            <li>Xem mọi lớp, học sinh, bài nộp, điểm và tin nhắn</li>
            <li>Lưu nháp và gửi nhận xét, giao và sửa bài tập, nhắn tin cho học sinh</li>
            <li>Cập nhật buổi đã dạy, tạo giáo trình</li>
          </ul>
        </div>
        <div>
          <p className="font-extrabold">Claude không làm được</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            <li>Xem hay đổi mật khẩu, thêm hoặc xóa tài khoản</li>
            <li>Xóa lớp, bài tập hay học sinh</li>
          </ul>
        </div>
      </div>

      <p className="rounded-2xl border border-[#f3d9a4] bg-[#fff8e8] px-4 py-3 text-sm text-[#6b4a05]">
        Chỉ bấm Cho phép nếu chính thầy cô vừa bấm kết nối trong Claude. Sau khi cho phép, trang này
        chuyển về <strong>{returnHost}</strong>
        {onThisComputer ? " (chương trình đang chạy trên máy này)" : ""}.
      </p>

      {error && (
        <p role="alert" className="text-sm font-semibold text-[#b42318]">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => answer(true)}
          disabled={busy}
          className="btn-tangerine min-h-11 rounded-full px-6 py-2 text-sm font-extrabold disabled:opacity-60 cursor-pointer"
        >
          {busy ? "Đang kết nối…" : "Cho phép"}
        </button>
        <button
          type="button"
          onClick={() => answer(false)}
          disabled={busy}
          className="min-h-11 rounded-full border border-[#d6e6fb] bg-white px-6 py-2 text-sm font-bold text-[#10243f] hover:bg-[#eef5ff] disabled:opacity-60 cursor-pointer"
        >
          Không
        </button>
      </div>
    </div>
  );
}
