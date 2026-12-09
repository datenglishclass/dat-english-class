"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";

export function ChangePasswordForm() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    if (next !== confirm) {
      setMessage({ ok: false, text: "Hai lần nhập mật khẩu mới chưa khớp." });
      return;
    }
    setSaving(true);
    const res = await fetch("/api/auth/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword: current, newPassword: next }),
    });
    const json = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      setMessage({ ok: false, text: json.error || "Không đổi được mật khẩu." });
      return;
    }
    setCurrent("");
    setNext("");
    setConfirm("");
    setMessage({
      ok: true,
      text: "Đã đổi mật khẩu. Các thiết bị khác đã được đăng xuất.",
    });
  }

  const field = "pill-input w-full px-3.5 py-2 text-sm";
  return (
    <form onSubmit={handleSubmit} className="card-soft w-full p-5 sm:p-6 space-y-3.5">
      <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#163242]">
        <KeyRound className="h-5 w-5" />
        Đổi mật khẩu
      </h2>
      <label className="block text-xs font-bold text-[#355464]">
        Mật khẩu hiện tại
        <input
          type="password"
          required
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          className={`${field} mt-1`}
        />
      </label>
      <label className="block text-xs font-bold text-[#355464]">
        Mật khẩu mới (tối thiểu 8 ký tự)
        <input
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={next}
          onChange={(e) => setNext(e.target.value)}
          className={`${field} mt-1`}
        />
      </label>
      <label className="block text-xs font-bold text-[#355464]">
        Nhập lại mật khẩu mới
        <input
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          className={`${field} mt-1`}
        />
      </label>
      {message && (
        <p
          className={`text-xs font-bold ${message.ok ? "text-emerald-700" : "text-red-600"}`}
        >
          {message.text}
        </p>
      )}
      <button
        type="submit"
        disabled={saving}
        className="btn-tangerine rounded-full px-5 py-2 text-xs font-extrabold cursor-pointer"
      >
        {saving ? "Đang lưu..." : "Đổi mật khẩu"}
      </button>
    </form>
  );
}
