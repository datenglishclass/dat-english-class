"use client";

import { useEffect, useState } from "react";
import { Users } from "lucide-react";
import { askConfirm, type ConfirmOptions } from "./ConfirmDialog";

type Teacher = {
  id: string;
  name: string;
  email: string;
  disabled: boolean;
  isMain: boolean;
};

type Notice = { email: string; password: string; title: string } | null;

/** Main teacher only: add co-teachers, reset their password, lock/unlock. */
export function TeacherTeamPanel() {
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<Notice>(null);

  async function load() {
    const res = await fetch("/api/teachers");
    if (res.ok) setTeachers((await res.json()).teachers);
  }
  useEffect(() => {
    load();
  }, []);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice(null);
    setBusy(true);
    const res = await fetch("/api/teachers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(json.error || "Không thêm được.");
      return;
    }
    setNotice({
      title: `Đã tạo tài khoản cho ${json.teacher.name}`,
      email: json.teacher.email,
      password: json.password,
    });
    setName("");
    setEmail("");
    load();
  }

  async function act(t: Teacher, action: "reset-password" | "lock" | "unlock") {
    const ask: ConfirmOptions | null =
      action === "lock"
        ? {
            title: `Khóa tài khoản ${t.name}?`,
            message:
              "Thầy/cô sẽ bị đăng xuất và không vào được nữa. Lớp, bài chấm và feedback vẫn giữ nguyên.",
            confirmLabel: "Khóa tài khoản",
            tone: "danger",
          }
        : action === "reset-password"
          ? {
              title: `Tạo mật khẩu mới cho ${t.name}?`,
              message: "Mật khẩu cũ sẽ hết dùng được.",
              confirmLabel: "Tạo mật khẩu mới",
            }
          : null;
    if (ask && !(await askConfirm(ask))) return;
    setError("");
    setNotice(null);
    const res = await fetch(`/api/teachers/${t.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Không thực hiện được.");
      return;
    }
    if (json.password) {
      setNotice({ title: `Mật khẩu mới của ${t.name}`, email: t.email, password: json.password });
    }
    load();
  }

  const field = "pill-input w-full px-3.5 py-2 text-sm";
  return (
    <section className="card-soft w-full p-5 sm:p-6 space-y-4">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#163242]">
          <Users className="h-5 w-5" />
          Thầy cô dạy chung
        </h2>
        <p className="mt-1 text-xs text-[#5c7494]">
          Mọi thầy cô đều thấy và quản lý được tất cả các lớp. Feedback ghi tên người chấm.
        </p>
      </div>

      <ul className="divide-y divide-[#e3edf7] rounded-2xl border border-[#e3edf7] bg-white">
        {teachers.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <div>
              <p className="text-sm font-bold text-[#10243f]">
                {t.name}
                {t.isMain && (
                  <span className="ml-2 rounded-full bg-[#eef5ff] px-2 py-0.5 text-[12px] font-bold text-[#256fe5]">
                    Tài khoản chính
                  </span>
                )}
                {t.disabled && (
                  <span className="ml-2 rounded-full bg-red-50 px-2 py-0.5 text-[12px] font-bold text-red-600">
                    Đã khóa
                  </span>
                )}
              </p>
              <p className="text-xs text-[#5c7494]">{t.email}</p>
            </div>
            {!t.isMain && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => act(t, "reset-password")}
                  className="rounded-full border border-[#d6e6fb] px-3 py-1 text-xs font-bold text-[#256fe5] hover:bg-[#eef5ff] cursor-pointer"
                >
                  Đặt lại mật khẩu
                </button>
                <button
                  type="button"
                  onClick={() => act(t, t.disabled ? "unlock" : "lock")}
                  className={`rounded-full border px-3 py-1 text-xs font-bold cursor-pointer ${
                    t.disabled
                      ? "border-[#bfe8d3] text-[#1f9d5c] hover:bg-[#ecfaf2]"
                      : "border-red-200 text-red-600 hover:bg-red-50"
                  }`}
                >
                  {t.disabled ? "Mở khóa" : "Khóa"}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await askConfirm({
                      title: `Xóa hẳn tài khoản ${t.name}?`,
                      message: `${t.email} sẽ không đăng nhập được nữa. Không khôi phục được.`,
                      confirmLabel: "Xóa tài khoản",
                      tone: "danger",
                    });
                    if (!ok) return;
                    setError("");
                    setNotice(null);
                    const res = await fetch(`/api/teachers/${t.id}`, { method: "DELETE" });
                    const json = await res.json().catch(() => ({}));
                    if (!res.ok) setError(json.error || "Không xóa được.");
                    load();
                  }}
                  className="rounded-full border border-[#e3edf7] px-3 py-1 text-xs font-bold text-[#5c7494] hover:bg-[#f4f8fc] cursor-pointer"
                >
                  Xóa
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>

      {notice && (
        <div className="rounded-2xl border border-[#bfe8d3] bg-[#ecfaf2] p-4 text-sm text-[#14532d] space-y-1">
          <p className="font-extrabold">{notice.title}</p>
          <p>
            Email: <b>{notice.email}</b>
          </p>
          <p>
            Mật khẩu: <b className="font-mono">{notice.password}</b>
          </p>
          <p className="text-xs">
            Chép lại gửi cho thầy/cô ngay: mật khẩu chỉ hiện một lần. Họ nên tự đổi ở trang Tài khoản.
          </p>
        </div>
      )}
      {error && <p className="text-sm font-semibold text-red-600">{error}</p>}

      <form onSubmit={add} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="block text-xs font-bold text-[#355464]">
          Tên thầy/cô
          <input
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Cô Lan"
            className={`${field} mt-1`}
          />
        </label>
        <label className="block text-xs font-bold text-[#355464]">
          Email đăng nhập
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="lan@gmail.com"
            className={`${field} mt-1`}
          />
        </label>
        <button
          type="submit"
          disabled={busy}
          className="btn-tangerine rounded-full px-5 py-2 text-sm font-extrabold disabled:opacity-60 cursor-pointer"
        >
          {busy ? "Đang thêm…" : "Thêm thầy cô"}
        </button>
      </form>
    </section>
  );
}
