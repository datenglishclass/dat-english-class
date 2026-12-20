"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, KeyRound, Sparkles, UserPlus } from "lucide-react";
import { BrandMascot } from "@/components/AppShell";
import { isDemoMode } from "@/lib/mode";

const DEMO = isDemoMode();

const DEMO_ACCOUNTS = [
  {
    label: "Thầy Đạt (Giáo viên)",
    email: "teacher@datenglish.vn",
    role: "Quản lý 2 lớp, bài tập, giáo trình & chấm bài",
    badge: "GV",
    color: "#256FE5",
  },
  {
    label: "Nguyễn Thùy Linh (HS)",
    email: "linh@student.vn",
    role: "Speaking Part 2 mốc 0:42 & Writing có file Word",
    badge: "HS",
    color: "#2EB872",
  },
  {
    label: "Trần Quang Minh (HS)",
    email: "minh@student.vn",
    role: "Writing Task 2 đã nộp bản sửa V2",
    badge: "HS",
    color: "#F5A623",
  },
  {
    label: "Lê Hoàng An (HS)",
    email: "an@student.vn",
    role: "Kiểm tra quyền riêng tư giữa 2 học sinh",
    badge: "HS",
    color: "#4EA8DE",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState(DEMO ? "teacher@datenglish.vn" : "");
  const [password, setPassword] = useState(DEMO ? "demo1234" : "");
  const [name, setName] = useState("");
  const [inviteCode, setInviteCode] = useState(DEMO ? "DAT-65T35" : "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function doLogin(targetEmail: string, targetPassword: string) {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail, password: targetPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Đăng nhập thất bại.");
        setLoading(false);
        return;
      }
      // Came from "connect Claude": go back there. Only that page, never another site.
      const next = new URLSearchParams(window.location.search).get("next") ?? "";
      if (next.startsWith("/oauth/authorize?")) {
        window.location.assign(next);
        return;
      }
      router.push(data.user.role === "teacher" ? "/teacher/classes" : "/student");
      router.refresh();
    } catch {
      setError("Không thể kết nối máy chủ.");
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === "login") {
      await doLogin(email, password);
      return;
    }

    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password, inviteCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Đăng ký thất bại.");
        setLoading(false);
        return;
      }
      router.push("/student");
      router.refresh();
    } catch {
      setError("Không thể kết nối máy chủ.");
      setLoading(false);
    }
  }

  return (
    <div
      className="min-h-screen flex flex-col justify-between p-4 sm:p-8 relative overflow-hidden bg-[#226ce0] bg-cover bg-center"
      style={{
        backgroundImage:
          "linear-gradient(115deg, rgba(16, 56, 140, 0.72) 0%, rgba(34, 108, 224, 0.45) 60%, rgba(16, 36, 63, 0.35) 100%), url('/images/hero-ielts-journey.jpg')",
      }}
    >
      <div className="relative z-10 mx-auto w-full max-w-5xl flex items-center justify-between pb-4">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-full bg-white/92 px-4 py-2 text-xs font-extrabold text-[#10243f] shadow-sm hover:bg-white transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Về trang chủ
        </Link>
        <Link href="/" className="flex items-center gap-2 text-white font-extrabold text-sm">
          <span className="flex h-9 items-center justify-center rounded-xl bg-white/95 px-2 py-1 shadow-xs">
            <BrandMascot size={24} />
          </span>
          DAT&apos;S ENGLISH CLASS
        </Link>
      </div>

      <div className="relative z-10 mx-auto w-full max-w-5xl flex-1 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center py-4">
        {/* Left column */}
        <div className="lg:col-span-6 text-white space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/20 backdrop-blur-md border border-white/30 px-4 py-1.5 text-xs font-bold text-white">
            <Sparkles className="h-3.5 w-3.5 text-[#fde68a]" />
            DAT'S ENGLISH CLASS · IELTS Workspace
          </div>

          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight leading-tight">
            Đăng nhập để tiếp tục hành trình{" "}
            <span className="font-editorial italic text-[#fff7dc]">
              tiến bộ
            </span>{" "}
            cùng lớp học.
          </h1>

          {/* One-click Demo Accounts */}
          {DEMO && (
          <div className="rounded-3xl bg-white/95 backdrop-blur-md p-5 border border-white shadow-xl space-y-3 text-[#10243f]">
            <p className="text-xs font-bold text-[#4b6584]">
              Đăng nhập nhanh tài khoản Demo (mật khẩu chung:{" "}
              <code className="font-extrabold text-[#10243f]">demo1234</code>)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={loading}
                  onClick={() => doLogin(acc.email, "demo1234")}
                  className="flex items-center gap-2.5 rounded-2xl border border-[#dce8f8] bg-[#f7faff] p-2.5 text-left hover:border-[#256fe5] hover:bg-white transition cursor-pointer"
                >
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white"
                    style={{ backgroundColor: acc.color }}
                  >
                    {acc.badge}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold text-[#10243f]">
                      {acc.label}
                    </p>
                    <p className="truncate text-[12px] text-[#5c7494]">
                      {acc.role}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
          )}
        </div>

        {/* Right floating auth card */}
        <div className="lg:col-span-6">
          <div className="card-soft p-6 sm:p-8 bg-white/98 shadow-2xl">
            <div className="flex rounded-full bg-[#eef5ff] p-1 border border-[#d6e6fb] mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError("");
                }}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-full py-2 text-sm font-bold transition cursor-pointer ${
                  mode === "login"
                    ? "bg-white text-[#10243f] shadow-xs"
                    : "text-[#4b6584]"
                }`}
              >
                <KeyRound className="h-4 w-4 text-[#256fe5]" />
                Đăng nhập
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError("");
                }}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-full py-2 text-sm font-bold transition cursor-pointer ${
                  mode === "register"
                    ? "bg-white text-[#10243f] shadow-xs"
                    : "text-[#4b6584]"
                }`}
              >
                <UserPlus className="h-4 w-4 text-[#2eb872]" />
                Học sinh vào lớp
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === "register" && (
                <div>
                  <label className="block text-xs font-bold text-[#355464] mb-1.5">
                    Họ và tên học sinh
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ví dụ: Nguyễn Minh Khang"
                    className="pill-input w-full px-4 py-2.5 text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#355464] mb-1.5">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ten@email.com"
                  className="pill-input w-full px-4 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#355464] mb-1.5">
                  Mật khẩu
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="pill-input w-full px-4 py-2.5 text-sm"
                />
              </div>

              {mode === "register" && (
                <div>
                  <label className="block text-xs font-bold text-[#355464] mb-1.5">
                    Mã mời lớp học (từ giáo viên)
                  </label>
                  <input
                    type="text"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    placeholder="VD: DAT-65T35 (thầy/cô gửi mã lớp)"
                    className="pill-input w-full px-4 py-2.5 text-sm uppercase tracking-wider font-semibold"
                  />
                </div>
              )}

              {error && (
                <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs font-semibold text-red-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="btn-tangerine w-full inline-flex items-center justify-center gap-2 rounded-full py-3 text-sm font-extrabold cursor-pointer"
              >
                {loading
                  ? "Đang xử lý..."
                  : mode === "login"
                  ? "Đăng nhập vào Dashboard"
                  : "Tạo tài khoản & Tham gia lớp"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </div>

      <div className="relative z-10 h-4" />
    </div>
  );
}
