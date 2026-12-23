"use client";

import { useCallback, useRef, useState } from "react";
import { isDemoMode } from "@/lib/mode";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowRight,
  BellRing,
  BookOpen,
  CalendarClock,
  ChevronRight,
  ClipboardCheck,
  FileCheck2,
  LogOut,
  MessageSquareHeart,
  RotateCcw,
  Smartphone,
  Sparkles,
  Target,
} from "lucide-react";
import type { SessionUser } from "@/lib/types";
import type {
  HomeNotification,
  NotificationIcon,
  NotificationTone,
} from "@/lib/home-notifications";
import { BrandMascot } from "./AppShell";
import { StorybookWorldCanvas } from "./StorybookWorldCanvas";
import { Mascot3DScene } from "./Mascot3DScene";
import { NoelWorldCanvas } from "./noel/NoelWorldCanvas";
import { useNoel } from "@/lib/noel";
import { PromoShowcaseSection } from "./PromoShowcaseSection";
import { MagneticButton } from "./InteractiveMotionPrimitives";

function renderNotificationIcon(icon: NotificationIcon) {
  switch (icon) {
    case "recheck":
      return <RotateCcw className="h-4 w-4 stroke-[2.4]" />;
    case "grade":
      return <FileCheck2 className="h-4 w-4 stroke-[2.3]" />;
    case "review":
      return <BookOpen className="h-4 w-4 stroke-[2.3]" />;
    case "homework":
      return <ClipboardCheck className="h-4 w-4 stroke-[2.3]" />;
    case "revision":
      return <BellRing className="h-4 w-4 stroke-[2.3]" />;
    case "feedback":
      return <MessageSquareHeart className="h-4 w-4 stroke-[2.3]" />;
    case "goal":
      return <Target className="h-4 w-4 stroke-[2.3]" />;
    case "calendar":
      return <CalendarClock className="h-4 w-4 stroke-[2.3]" />;
    default:
      return <Sparkles className="h-4 w-4 stroke-[2.3]" />;
  }
}

function getToneClasses(tone: NotificationTone) {
  switch (tone) {
    case "coral":
      return {
        iconBg: "bg-[#fff0ee] text-[#e5484d] border border-[#ffd4d0]",
        badgeBg: "bg-[#fff1f0] text-[#c83238]",
        dot: "bg-[#ef4444]",
      };
    case "amber":
      return {
        iconBg: "bg-[#fff7e6] text-[#d97706] border border-[#fde4ad]",
        badgeBg: "bg-[#fff5db] text-[#b45309]",
        dot: "bg-[#f59e0b]",
      };
    case "green":
      return {
        iconBg: "bg-[#eafaf1] text-[#1f9d5c] border border-[#c7f0d9]",
        badgeBg: "bg-[#e9f9f0] text-[#167947]",
        dot: "bg-[#22c55e]",
      };
    default:
      return {
        iconBg: "bg-[#edf5ff] text-[#256fe5] border border-[#cfe2ff]",
        badgeBg: "bg-[#eef5ff] text-[#1d5ec9]",
        dot: "bg-[#3b82f6]",
      };
  }
}

const STAIRCASE_OFFSETS = [
  "lg:mr-0",
  "lg:mr-10",
  "lg:mr-20",
  "lg:mr-32",
] as const;

const FLOAT_DELAYS = ["0s", "-1.3s", "-2.6s", "-3.9s"] as const;
const RISE_DELAYS = ["220ms", "320ms", "420ms", "520ms"] as const;

export function LandingHomeView({
  user,
  notifications,
}: {
  user: SessionUser | null;
  notifications: HomeNotification[];
}) {
  const router = useRouter();
  const noel = useNoel();
  const [quickLoading, setQuickLoading] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  // Direct GPU-accelerated DOM refs updated at 60fps from StorybookWorldCanvas (zero React re-renders)
  const stageRef = useRef<HTMLDivElement | null>(null);
  const headlineRef = useRef<HTMLDivElement | null>(null);

  const handleParallaxUpdate = useCallback((nx: number, ny: number) => {
    if (stageRef.current) {
      const rotY = nx * 7.5;
      const rotX = -ny * 5.5;
      const tx = -nx * 12;
      const ty = -ny * 9;
      stageRef.current.style.transform = `perspective(1200px) rotateX(${rotX.toFixed(
        2
      )}deg) rotateY(${rotY.toFixed(2)}deg) translate3d(${tx.toFixed(
        1
      )}px, ${ty.toFixed(1)}px, 0)`;
    }
    if (headlineRef.current) {
      const hx = -nx * 6;
      const hy = -ny * 4;
      headlineRef.current.style.transform = `translate3d(${hx.toFixed(
        1
      )}px, ${hy.toFixed(1)}px, 0)`;
    }
  }, []);

  async function quickDemoLogin(email: string) {
    setQuickLoading(email);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: "demo1234" }),
    });
    if (res.ok) {
      router.refresh();
      setQuickLoading(null);
    } else {
      setQuickLoading(null);
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.refresh();
    setLoggingOut(false);
  }

  const dashboardHref =
    user?.role === "teacher"
      ? "/teacher/classes"
      : user?.role === "student"
      ? "/student"
      : "/login";

  const shortName = user
    ? user.role === "teacher"
      ? user.name
      : user.name.split(" ").slice(-1)[0] || user.name
    : "";

  return (
    <div className="min-h-screen w-full overflow-x-clip">
      <main className="relative min-h-screen w-full flex flex-col justify-between overflow-hidden bg-[#1b63dc] noel:bg-[#17408f] text-[#10243f]">
      {/* Live 60fps world: the meadow, or its Christmas Eve in December */}
      {noel === true && <NoelWorldCanvas onParallaxUpdate={handleParallaxUpdate} />}
      {noel === false && <StorybookWorldCanvas onParallaxUpdate={handleParallaxUpdate} />}

      {/* Subtle left-side scrim so editorial white copy stays effortlessly readable */}
      <div
        className="pointer-events-none absolute inset-0 z-[2]"
        style={{
          background:
            "linear-gradient(108deg, rgba(16, 60, 158, 0.56) 0%, rgba(28, 94, 210, 0.2) 44%, rgba(28, 94, 210, 0) 74%)",
        }}
      />

      {/* Minimalist Transparent Navigation Bar */}
      <header className="relative z-30 mx-auto w-full max-w-7xl px-4 sm:px-8 pt-5 pb-2 flex items-center justify-between gap-3 sm:gap-4">
        <Link href="/" className="flex min-w-0 items-center gap-2 sm:gap-2.5 group">
          <span className="flex h-10 shrink-0 items-center justify-center rounded-xl bg-white/96 px-2 sm:px-2.5 py-1.5 shadow-md group-hover:scale-105 transition">
            <BrandMascot size={26} />
          </span>
          <span className="whitespace-nowrap text-sm sm:text-lg font-extrabold tracking-tight text-white drop-shadow-xs">
            DAT&apos;S ENGLISH CLASS
          </span>
        </Link>

        {user?.role === "teacher" && (
          <nav className="hidden md:flex items-center gap-7 text-sm font-semibold text-white/92">
            <Link href="/teacher/classes" className="hover:text-white transition">
              Lớp học
            </Link>
            <Link href="/teacher/homework" className="hover:text-white transition">
              Bài tập
            </Link>
            <Link
              href="/teacher/curriculums"
              className="hover:text-white transition"
            >
              Giáo trình
            </Link>
            <Link
              href="/teacher/leaderboard"
              className="hover:text-white transition"
            >
              Xếp hạng
            </Link>
          </nav>
        )}

        {user?.role === "student" && (
          <nav className="hidden md:flex items-center gap-7 text-sm font-semibold text-white/92">
            <Link href="/student" className="hover:text-white transition">
              Bài tập
            </Link>
            <Link
              href="/student/feedback"
              className="hover:text-white transition"
            >
              Feedback
            </Link>
            <Link
              href="/student/streak"
              className="hover:text-white transition"
            >
              Chuỗi &amp; Xếp hạng
            </Link>
          </nav>
        )}

        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          {user ? (
            <>
              <span className="hidden sm:inline-flex items-center gap-2 rounded-full bg-white/16 backdrop-blur-md border border-white/25 px-3.5 py-1.5 text-xs font-bold text-white">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: user.avatarColor || "#6ee7b7" }}
                />
                {user.name}
              </span>
              <Link
                href={dashboardHref}
                className="inline-flex min-h-11 sm:min-h-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-4 sm:px-5 py-2 text-sm font-bold text-[#10243f] shadow-lg hover:bg-[#f4f8ff] hover:-translate-y-0.5 transition"
              >
                <span className="sm:hidden">Vào lớp</span>
                <span className="hidden sm:inline">Vào Dashboard</span>
                <ArrowRight className="hidden sm:block h-4 w-4" />
              </Link>
              {/* On phones, sign-out lives inside the app's own top bar */}
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                title="Đăng xuất"
                aria-label="Đăng xuất"
                className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/92 border border-white text-[#10243f] shadow-lg hover:bg-white hover:-translate-y-0.5 transition cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="hidden sm:inline text-sm font-semibold text-white/95 hover:text-white px-3 py-2 transition"
              >
                Đăng nhập
              </Link>
              <Link
                href="/login"
                className="inline-flex min-h-11 sm:min-h-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-4 sm:px-5 py-2 text-sm font-bold text-[#10243f] shadow-lg hover:bg-[#f4f8ff] hover:-translate-y-0.5 transition"
              >
                <span className="sm:hidden">Đăng nhập</span>
                <span className="hidden sm:inline">Bắt đầu</span>
                <ArrowRight className="hidden sm:block h-4 w-4" />
              </Link>
            </>
          )}
        </div>
      </header>

      {/* Main Full-Viewport Interactive Stage (z-30 with pointer-events-none wrapper so Mascot3DScene at z-10 stays clickable in open meadow space while CTA buttons sit decisively above!) */}
      <div className="pointer-events-none relative z-30 mx-auto w-full max-w-7xl flex-1 px-5 sm:px-8 pt-6 pb-8 lg:pt-9 lg:pb-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Compact Personalized Greeting & Primary Action */}
        <div
          ref={headlineRef}
          className="pointer-events-auto relative z-30 lg:col-span-5 space-y-4 max-w-xl will-change-transform lg:pt-1"
        >
          <div
            className="animate-hero-rise inline-flex items-center gap-2 rounded-full bg-white/16 backdrop-blur-md border border-white/28 px-3.5 py-1 text-[12px] font-extrabold uppercase tracking-[0.13em] text-white"
            style={{ animationDelay: "60ms" }}
          >
            <span className="h-2 w-2 rounded-full bg-[#86efac] animate-pulse" />
            {user
              ? user.role === "teacher"
                ? `THÔNG BÁO CỦA ${user.name.toUpperCase()}`
                : `GÓC HỌC TẬP · ${user.name.toUpperCase()}`
              : (
                  <>
                    <span className="noel:hidden">DAT&apos;S ENGLISH CLASS · IELTS PORTAL</span>
                    <span className="hidden noel:inline">Giáng sinh an lành cả lớp nhé</span>
                  </>
                )}
          </div>

          <h1
            className="animate-hero-rise text-3xl sm:text-5xl lg:text-[48px] font-bold tracking-tight text-white leading-[1.14] drop-shadow-xs"
            style={{ animationDelay: "140ms" }}
          >
            {user ? (
              user.role === "teacher" ? (
                <>
                  <span className="sm:whitespace-nowrap">
                    Chào {shortName},
                  </span>
                  <br />
                  <span className="sm:whitespace-nowrap">
                    lớp hôm nay{" "}
                    <span className="font-editorial italic font-semibold text-[#fff4cc]">
                      sẵn sàng.
                    </span>
                  </span>
                </>
              ) : (
                <>
                  <span className="sm:whitespace-nowrap">
                    Chào {shortName},
                  </span>
                  <br />
                  <span className="sm:whitespace-nowrap">
                    cùng thêm một bước{" "}
                    <span className="font-editorial italic font-semibold text-[#fff4cc]">
                      tiến bộ.
                    </span>
                  </span>
                </>
              )
            ) : (
              <>
                <span className="sm:whitespace-nowrap">
                  Học IELTS nhẹ nhàng,
                </span>
                <br />
                <span className="sm:whitespace-nowrap">
                  rõ từng bước{" "}
                  <span className="font-editorial italic font-semibold text-[#fff4cc]">
                    tiến bộ.
                  </span>
                </span>
              </>
            )}
          </h1>

          <p
            className="animate-hero-rise text-sm sm:text-[15px] text-white/92 leading-relaxed font-medium max-w-md"
            style={{ animationDelay: "220ms" }}
          >
            {user
              ? user.role === "teacher"
                ? "4 thông báo ưu tiên từ các lớp của thầy hiện ngay ở 4 ô bên cạnh — chạm vào để mở thẳng bài chấm hoặc lớp học."
                : "Bài cần sửa, hạn nộp và góp ý mới nhất của riêng bạn đều hiện sẵn ở 4 ô bên cạnh."
              : "Đăng nhập để xem thông báo cá nhân của bạn trên trang chủ cùng 3 bạn mascot bộ sách IELTS."}
          </p>

          <div
            className="animate-hero-rise flex flex-wrap items-center gap-2.5 pt-1"
            style={{ animationDelay: "300ms" }}
          >
            {user ? (
              <MagneticButton
                onClick={() => router.push(dashboardHref)}
                className="btn-tangerine btn-sheen inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold cursor-pointer"
              >
                {user.role === "teacher"
                  ? "Vào không gian giảng dạy"
                  : "Mở góc học tập của bạn"}
                <ArrowRight className="h-4 w-4" />
              </MagneticButton>
            ) : (
              <>
                <MagneticButton
                  onClick={() => router.push("/login")}
                  className="btn-tangerine btn-sheen inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold cursor-pointer"
                >
                  Đăng nhập lớp học
                  <ArrowRight className="h-4 w-4" />
                </MagneticButton>
                <Link
                  href="/cai-app"
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white/18 backdrop-blur-md border border-white/35 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/28 transition"
                >
                  <Smartphone className="h-4 w-4" />
                  Cài app trên điện thoại
                </Link>

                {isDemoMode() && (
                <>
                <button
                  type="button"
                  disabled={Boolean(quickLoading)}
                  onClick={() => quickDemoLogin("teacher@datenglish.vn")}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/18 backdrop-blur-md border border-white/35 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/28 transition cursor-pointer"
                >
                  {quickLoading === "teacher@datenglish.vn"
                    ? "Đang tải..."
                    : "Demo Giáo viên"}
                </button>

                <button
                  type="button"
                  disabled={Boolean(quickLoading)}
                  onClick={() => quickDemoLogin("linh@student.vn")}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/18 backdrop-blur-md border border-white/35 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/28 transition cursor-pointer"
                >
                  {quickLoading === "linh@student.vn"
                    ? "Đang tải..."
                    : "Demo Học sinh"}
                </button>
                </>
                )}
              </>
            )}
          </div>
        </div>

        {/* Right 4 Floating Interactive Notification Cards (Personalized to Logged-in User!) */}
        <div className="pointer-events-auto lg:col-span-7 relative lg:pt-1">
          <div
            ref={stageRef}
            className="relative flex flex-col gap-3.5 items-stretch lg:items-end will-change-transform"
            style={{ transformStyle: "preserve-3d" }}
          >
            {/* Animated Curved Luminous Energy Trail connecting the 4 Floating Cards */}
            <svg
              className="pointer-events-none hidden lg:block absolute inset-0 w-full h-full z-0"
              viewBox="0 0 560 410"
              fill="none"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path
                d="M175 365 C 235 322, 255 270, 300 245 C 350 215, 365 162, 410 132 C 450 105, 478 62, 512 36"
                stroke="rgba(255, 246, 204, 0.85)"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray="10 10"
                className="animate-path-flow"
              />
            </svg>

            {notifications.slice(0, 4).map((item, idx) => {
              const tone = getToneClasses(item.tone);
              const offsetClass = STAIRCASE_OFFSETS[idx] ?? "lg:mr-0";
              return (
                <div
                  key={item.id}
                  className={`animate-hero-rise relative z-10 w-full sm:w-[388px] ${offsetClass}`}
                  style={{ animationDelay: RISE_DELAYS[idx] ?? "240ms" }}
                >
                  <Link
                    href={item.href}
                    className="storybook-float-card animate-card-float group rounded-2xl px-4 py-3.5 flex items-center gap-3.5 hover:-translate-y-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    style={{ animationDelay: FLOAT_DELAYS[idx] ?? "0s" }}
                  >
                    <span
                      className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-xs ${tone.iconBg}`}
                    >
                      {renderNotificationIcon(item.icon)}
                      {item.urgent && (
                        <span
                          className={`absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full ring-2 ring-white ${tone.dot}`}
                        />
                      )}
                    </span>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[12px] font-extrabold tracking-tight whitespace-nowrap ${tone.badgeBg}`}
                        >
                          {item.badge}
                        </span>
                        <span className="shrink-0 text-[12px] font-bold text-[#647b99] whitespace-nowrap">
                          {item.meta}
                        </span>
                      </div>
                      <p className="text-[13.5px] font-extrabold text-[#10243f] truncate group-hover:text-[#1f62d6] transition">
                        {item.title}
                      </p>
                      <p className="text-xs font-medium text-[#546d8c] truncate">
                        {item.subtitle}
                      </p>
                    </div>

                    <ChevronRight className="h-4 w-4 shrink-0 text-[#8ca3bf] group-hover:text-[#1f62d6] group-hover:translate-x-0.5 transition" />
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Single Responsive 3D Book Mascot Hilltop Stage (One WebGL context, sits at z-10 below hero CTA z-30 so CTA clicks are never blocked!) */}
      <div className="relative lg:absolute lg:bottom-[14px] lg:left-[4%] xl:left-[7%] mx-auto w-full max-w-[460px] lg:max-w-none lg:w-[560px] xl:w-[610px] h-[270px] lg:h-[310px] xl:h-[340px] z-10 pointer-events-auto">
        {noel !== null && <Mascot3DScene noel={noel} />}
      </div>

      {/* Subtle Bottom Interactive Hint & Playful Scroll Pill to Thầy Đạt Promo Showcase */}
      <div className="relative z-30 mx-auto w-full max-w-7xl px-5 sm:px-8 pb-4 flex flex-wrap items-center justify-between gap-3 pointer-events-none">
        <span className="hidden lg:inline-flex items-center gap-1.5 rounded-full bg-black/22 noel:bg-[#10243f]/70 backdrop-blur-md border border-white/20 px-3 py-1 text-[12px] font-semibold text-white/92">
          <Sparkles className="h-3 w-3 text-[#fde68a]" />
          3 bạn mascot bộ sách IELTS đang chơi tung sao · Nhấn vào để cổ vũ
        </span>

        <a
          href="#thay-dat-promo"
          className="pointer-events-auto ml-auto inline-flex items-center gap-2 rounded-full bg-white/95 px-4 py-1.5 text-xs font-extrabold text-[#10243f] shadow-lg hover:bg-[#fff9db] hover:-translate-y-0.5 transition"
        >
          <span>👋</span>
          <span>Gặp Thầy Đạt · IELTS 8.0</span>
          <ArrowDown className="h-3.5 w-3.5 text-[#256fe5] animate-bounce" />
        </a>
      </div>
    </main>

      {/* Playful Animated Official Promotional Poster Showcase with Fun Orbiting Icons */}
      <PromoShowcaseSection
        dashboardHref={dashboardHref}
        isLoggedIn={Boolean(user)}
      />
    </div>
  );
}
