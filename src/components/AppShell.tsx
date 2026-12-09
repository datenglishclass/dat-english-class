"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  ClipboardCheck,
  Flame,
  Home,
  LayoutGrid,
  LogOut,
  MessageSquareHeart,
  Trophy,
} from "lucide-react";
import type { SessionUser } from "@/lib/types";

export function BrandMascot({ size = 36 }: { size?: number }) {
  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src="/images/dat-logo.png"
      alt="DAT'S ENGLISH CLASS"
      style={{ height: size, width: "auto" }}
      className="object-contain select-none shrink-0"
    />
  );
}

export function AppShell({
  user,
  children,
}: {
  user: SessionUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  const isTeacher = user.role === "teacher";

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 border-b border-[#dce8f8] bg-white/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-5">
            <Link
              href={isTeacher ? "/teacher/classes" : "/student"}
              className="flex items-center gap-2.5 group"
            >
              <span className="flex h-10 items-center justify-center rounded-xl bg-white px-2.5 py-1.5 border border-[#e1ecfb] shadow-xs group-hover:scale-105 transition">
                <BrandMascot size={26} />
              </span>
              <div className="leading-tight whitespace-nowrap sm:hidden lg:block">
                <span className="block text-base font-extrabold tracking-tight text-[#10243f]">
                  DAT&apos;S ENGLISH CLASS
                </span>
                <span className="block text-[11px] font-medium text-[#5c7494]">
                  {isTeacher
                    ? "Dashboard giáo viên IELTS"
                    : "Góc học tập IELTS"}
                </span>
              </div>
            </Link>

            {isTeacher ? (
              <nav className="hidden sm:flex items-center gap-1 rounded-full bg-[#eef5ff] p-1 border border-[#d6e6fb]">
                <Link
                  href="/teacher/classes"
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                    pathname.startsWith("/teacher/classes") ||
                    pathname.startsWith("/teacher/grading")
                      ? "bg-white text-[#10243f] shadow-xs"
                      : "text-[#4b6584] hover:text-[#10243f]"
                  }`}
                >
                  <LayoutGrid className="h-4 w-4 text-[#256fe5]" />
                  Lớp học
                </Link>
                <Link
                  href="/teacher/homework"
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                    pathname.startsWith("/teacher/homework")
                      ? "bg-white text-[#10243f] shadow-xs"
                      : "text-[#4b6584] hover:text-[#10243f]"
                  }`}
                >
                  <ClipboardCheck className="h-4 w-4 text-[#2eb872]" />
                  Homework
                </Link>
                <Link
                  href="/teacher/curriculums"
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                    pathname.startsWith("/teacher/curriculums")
                      ? "bg-white text-[#10243f] shadow-xs"
                      : "text-[#4b6584] hover:text-[#10243f]"
                  }`}
                >
                  <BookOpen className="h-4 w-4 text-[#f5a623]" />
                  Curriculum
                </Link>
                <Link
                  href="/teacher/leaderboard"
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                    pathname.startsWith("/teacher/leaderboard")
                      ? "bg-white text-[#10243f] shadow-xs"
                      : "text-[#4b6584] hover:text-[#10243f]"
                  }`}
                >
                  <Trophy className="h-4 w-4 text-[#ff6b35]" />
                  Xếp hạng
                </Link>
              </nav>
            ) : (
              <nav className="hidden sm:flex items-center gap-1 rounded-full bg-[#eef5ff] p-1 border border-[#d6e6fb]">
                <Link
                  href="/student"
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                    pathname === "/student" ||
                    pathname.startsWith("/student/assignments")
                      ? "bg-white text-[#10243f] shadow-xs"
                      : "text-[#4b6584] hover:text-[#10243f]"
                  }`}
                >
                  <ClipboardCheck className="h-4 w-4 text-[#256fe5]" />
                  Bài tập
                </Link>
                <Link
                  href="/student/feedback"
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                    pathname.startsWith("/student/feedback")
                      ? "bg-white text-[#10243f] shadow-xs"
                      : "text-[#4b6584] hover:text-[#10243f]"
                  }`}
                >
                  <MessageSquareHeart className="h-4 w-4 text-[#2eb872]" />
                  Feedback
                </Link>
                <Link
                  href="/student/streak"
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                    pathname.startsWith("/student/streak")
                      ? "bg-white text-[#10243f] shadow-xs"
                      : "text-[#4b6584] hover:text-[#10243f]"
                  }`}
                >
                  <Flame className="h-4 w-4 text-[#ff6b35]" />
                  Chuỗi &amp; Xếp hạng
                </Link>
              </nav>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="hidden md:inline-flex items-center gap-1 rounded-full border border-[#dce8f8] bg-white px-3 py-1.5 text-xs font-semibold text-[#4b6584] hover:border-[#256fe5] hover:text-[#10243f] transition"
              title="Xem trang chủ website"
            >
              <Home className="h-3.5 w-3.5" />
              Trang chủ
            </Link>

            <Link
              href="/account"
              title="Tài khoản · đổi mật khẩu"
              className="flex items-center gap-2 rounded-full bg-[#f3f8ff] px-3 py-1.5 border border-[#dce8f8] hover:border-[#256fe5] transition"
            >
              <span
                className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white"
                style={{ backgroundColor: user.avatarColor || "#256FE5" }}
              >
                {user.name.trim().slice(0, 1).toUpperCase()}
              </span>
              <div className="hidden md:block leading-tight">
                <p className="text-xs font-bold text-[#10243f]">{user.name}</p>
                <p className="text-[11px] text-[#5c7494]">
                  {isTeacher ? "Giáo viên" : "Học sinh"}
                </p>
              </div>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#dce8f8] bg-white px-3 py-1.5 text-xs font-semibold text-[#4b6584] hover:border-[#10243f] hover:text-[#10243f] transition cursor-pointer"
              title="Đăng xuất"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Đăng xuất</span>
            </button>
          </div>
        </div>

        {/* Mobile quick nav */}
        {isTeacher ? (
          <div className="flex sm:hidden border-t border-[#e5eefb] px-4 py-2 gap-1.5 bg-[#f8fbff]">
            <Link
              href="/teacher/classes"
              className={`flex-1 text-center rounded-full py-1.5 text-[11px] font-bold ${
                pathname.startsWith("/teacher/classes")
                  ? "bg-[#256fe5] text-white"
                  : "bg-white text-[#4b6584] border border-[#dce8f8]"
              }`}
            >
              Lớp học
            </Link>
            <Link
              href="/teacher/homework"
              className={`flex-1 text-center rounded-full py-1.5 text-[11px] font-bold ${
                pathname.startsWith("/teacher/homework")
                  ? "bg-[#2eb872] text-white"
                  : "bg-white text-[#4b6584] border border-[#dce8f8]"
              }`}
            >
              Homework
            </Link>
            <Link
              href="/teacher/curriculums"
              className={`flex-1 text-center rounded-full py-1.5 text-[11px] font-bold ${
                pathname.startsWith("/teacher/curriculums")
                  ? "bg-[#10243f] text-white"
                  : "bg-white text-[#4b6584] border border-[#dce8f8]"
              }`}
            >
              Curriculum
            </Link>
            <Link
              href="/teacher/leaderboard"
              className={`flex-1 text-center rounded-full py-1.5 text-[11px] font-bold ${
                pathname.startsWith("/teacher/leaderboard")
                  ? "bg-[#ff6b35] text-white"
                  : "bg-white text-[#4b6584] border border-[#dce8f8]"
              }`}
            >
              Xếp hạng
            </Link>
          </div>
        ) : (
          <div className="flex sm:hidden border-t border-[#e5eefb] px-4 py-2 gap-2 bg-[#f8fbff]">
            <Link
              href="/student"
              className={`flex-1 text-center rounded-full py-1.5 text-xs font-bold ${
                pathname === "/student" ||
                pathname.startsWith("/student/assignments")
                  ? "bg-[#256fe5] text-white"
                  : "bg-white text-[#4b6584] border border-[#dce8f8]"
              }`}
            >
              Bài tập
            </Link>
            <Link
              href="/student/feedback"
              className={`flex-1 text-center rounded-full py-1.5 text-xs font-bold ${
                pathname.startsWith("/student/feedback")
                  ? "bg-[#2eb872] text-white"
                  : "bg-white text-[#4b6584] border border-[#dce8f8]"
              }`}
            >
              Feedback
            </Link>
            <Link
              href="/student/streak"
              className={`flex-1 text-center rounded-full py-1.5 text-xs font-bold ${
                pathname.startsWith("/student/streak")
                  ? "bg-[#ff6b35] text-white"
                  : "bg-white text-[#4b6584] border border-[#dce8f8]"
              }`}
            >
              Chuỗi 🔥
            </Link>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {children}
      </main>
    </div>
  );
}
