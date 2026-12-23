"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  GraduationCap,
  Headphones,
  Heart,
  MapPin,
  PartyPopper,
  Sparkles,
  Trophy,
} from "lucide-react";
import { BrandMascot } from "./AppShell";
import {
  MagneticButton,
  ScrollReveal,
  TiltSpotlightCard,
} from "./InteractiveMotionPrimitives";

interface FloatingPop {
  id: number;
  emoji: string;
  leftPct: number;
  dx1: number;
  dx2: number;
}

const FUN_EMOJIS = ["❤️", "⭐", "🔥", "🎉", "👏", "✨", "🥳", "💯"] as const;

const CREDENTIALS = [
  {
    icon: Trophy,
    emoji: "🏆",
    tone: "bg-amber-50 border-amber-200 text-amber-700",
    title: "IELTS Overall 8.0 (đạt 2 lần)",
    desc: "Đồng hành tận tâm, truyền cảm hứng học tiếng Anh bền vững.",
  },
  {
    icon: Headphones,
    emoji: "🎧",
    tone: "bg-[#eef5ff] border-[#cfe2ff] text-[#1d5ec9]",
    title: "9.0 Listening & Reading · 7.5 W & S",
    desc: "Nắm chắc chiến thuật làm bài và tiêu chí chấm điểm thực chiến.",
  },
  {
    icon: GraduationCap,
    emoji: "🎓",
    tone: "bg-emerald-50 border-emerald-200 text-emerald-700",
    title: "5 năm kinh nghiệm luyện thi IELTS",
    desc: "Tốt nghiệp Ngôn ngữ Anh & Sư phạm Anh, dạy dễ hiểu và sát từng em.",
  },
  {
    icon: MapPin,
    emoji: "📍",
    tone: "bg-rose-50 border-rose-200 text-rose-700",
    title: "151/22 Y Ngông, Buôn Ma Thuột",
    desc: "Không gian lớp học thân thiện, vui như đi picnic nhưng tiến bộ thật!",
  },
] as const;

export function PromoShowcaseSection({
  dashboardHref,
  isLoggedIn,
}: {
  dashboardHref: string;
  isLoggedIn: boolean;
}) {
  const [hearts, setHearts] = useState(128);
  const [pops, setPops] = useState<FloatingPop[]>([]);

  function triggerFunBurst() {
    setHearts((h) => h + 1);
    const now = Date.now();
    const nextBatch: FloatingPop[] = Array.from({ length: 6 }, (_, idx) => ({
      id: now + idx,
      emoji: FUN_EMOJIS[(now + idx) % FUN_EMOJIS.length],
      leftPct: 18 + Math.random() * 64,
      dx1: (Math.random() - 0.5) * 44,
      dx2: (Math.random() - 0.5) * 90,
    }));
    setPops((prev) => [...prev.slice(-14), ...nextBatch]);
    setTimeout(() => {
      setPops((prev) =>
        prev.filter((p) => !nextBatch.some((b) => b.id === p.id))
      );
    }, 1450);
  }

  return (
    <section
      id="thay-dat-promo"
      className="relative w-full overflow-hidden bg-gradient-to-b from-[#f6fbff] via-[#fffef7] to-[#eef6ff] text-[#10243f]"
    >
      {/* Soft Curved Cloud Wave Transition from Sunlit Meadow Hero */}
      <svg
        className="w-full h-10 sm:h-14 text-[#f6fbff] bg-[#2a6b29] noel:bg-[#a5c2ee] block -mb-px"
        viewBox="0 0 1440 72"
        preserveAspectRatio="none"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M0,44 C320,86 680,2 1080,38 C1260,54 1370,40 1440,22 L1440,72 L0,72 Z" />
      </svg>

      {/* Playful Floating Ambient Blobs & Cute Background Doodles */}
      <div className="pointer-events-none absolute -top-10 left-10 h-64 w-64 rounded-full bg-[#ffd43b]/18 blur-3xl" />
      <div className="pointer-events-none absolute bottom-10 right-8 h-72 w-72 rounded-full bg-[#3b8af0]/14 blur-3xl" />

      <div className="relative z-10 mx-auto max-w-7xl px-5 sm:px-8 py-10 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* LEFT: Official Animated Promotional Poster + Orbiting Fun Icons ("icon dui dui") */}
          <ScrollReveal className="lg:col-span-5 flex justify-center">
            <div className="relative w-full max-w-[300px] sm:max-w-[325px]">
              {/* Warm Glowing Halo behind Poster */}
              <div className="pointer-events-none absolute -inset-4 rounded-[2.6rem] bg-gradient-to-tr from-[#ffd43b]/45 via-[#3b8af0]/25 to-[#ff9f1c]/35 blur-2xl" />

              {/* Floating Fun Stickers Orbiting the Poster */}
              <div
                className="animate-sticker-bob hidden sm:flex items-center gap-1.5 absolute -top-5 -left-8 z-20 rounded-2xl bg-gradient-to-r from-[#ffcf33] to-[#ff9f1c] px-3.5 py-2 text-xs font-black text-[#422006] shadow-lg border-2 border-white"
              >
                <span className="text-base leading-none">🏆</span>
                <span>IELTS 8.0 ×2</span>
              </div>

              <div
                className="animate-sticker-wiggle hidden sm:flex items-center gap-1.5 absolute top-14 -right-9 z-20 rounded-2xl bg-gradient-to-r from-[#256fe5] to-[#38bdf8] px-3.5 py-2 text-xs font-black text-white shadow-lg border-2 border-white"
              >
                <span className="text-base leading-none">🎧</span>
                <span>9.0 L &amp; R</span>
              </div>

              <div
                className="animate-sticker-bob hidden sm:flex items-center gap-1.5 absolute bottom-20 -left-10 z-20 rounded-2xl bg-white px-3.5 py-2 text-xs font-extrabold text-[#10243f] shadow-lg border-2 border-[#dbeafe]"
                style={{ animationDelay: "-1.6s" }}
              >
                <span className="text-base leading-none">👋</span>
                <span>Hi lớp mình!</span>
              </div>

              <div
                className="animate-sticker-wiggle hidden sm:flex items-center gap-1.5 absolute -bottom-4 left-4 z-20 rounded-2xl bg-gradient-to-r from-[#fff1f2] to-[#ffe4e6] px-3.5 py-2 text-xs font-extrabold text-[#be123c] shadow-lg border-2 border-white"
                style={{ animationDelay: "-0.9s" }}
              >
                <span className="text-base leading-none">📍</span>
                <span>Buôn Ma Thuột</span>
              </div>

              {/* Interactive Bursting Emoji / Heart Layer */}
              <div className="pointer-events-none absolute inset-0 z-30 overflow-visible">
                {pops.map((p) => (
                  <span
                    key={p.id}
                    className="animate-reaction-rise absolute bottom-12 text-2xl select-none drop-shadow-sm"
                    style={
                      {
                        left: `${p.leftPct}%`,
                        "--rx": `${p.dx1}px`,
                        "--rx2": `${p.dx2}px`,
                      } as React.CSSProperties
                    }
                  >
                    {p.emoji}
                  </span>
                ))}
              </div>

              {/* 3D Mouse-Tilt Spotlight Poster Frame */}
              <TiltSpotlightCard className="relative z-10 rounded-[2.2rem] border-4 border-white bg-white p-2 shadow-2xl">
                <div className="relative overflow-hidden rounded-[1.75rem]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/images/dat-promo.jpg"
                    alt="Thầy Đạt — English Teacher IELTS 8.0 · DAT'S ENGLISH CLASS"
                    className="w-full h-auto block object-cover"
                  />
                </div>
              </TiltSpotlightCard>

              {/* Floating Clickable Heart Popper Button on Bottom-Right Corner */}
              <button
                type="button"
                onClick={triggerFunBurst}
                className="group absolute -bottom-5 -right-2 sm:-right-6 z-20 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#ff4d6d] to-[#ff758f] px-4 py-2.5 text-xs font-black text-white shadow-xl border-2 border-white hover:scale-105 active:scale-95 transition cursor-pointer"
              >
                <Heart className="h-4 w-4 fill-white text-white group-hover:scale-125 transition-transform" />
                <span>Thả tim!</span>
                <span className="rounded-full bg-white/25 px-2 py-0.5 text-[12px]">
                  {hearts}
                </span>
              </button>
            </div>
          </ScrollReveal>

          {/* RIGHT: Official Brand Identity + Playful Credentials + Fun CTA */}
          <ScrollReveal delayMs={120} className="lg:col-span-7 space-y-5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center rounded-2xl bg-white px-3.5 py-2 border border-[#d6e6fb] shadow-sm">
                <BrandMascot size={34} />
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fff7d6] border border-[#fde047] px-3.5 py-1.5 text-xs font-extrabold text-[#92400e]">
                <PartyPopper className="h-3.5 w-3.5 text-[#ea580c] animate-bounce" />
                @datenglishclass · Chào mừng đến với lớp Thầy Đạt!
              </span>
            </div>

            <div className="space-y-3">
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#10243f] leading-[1.18]">
                Học IELTS vui hết nấc,
                <br />
                band điểm vẫn{" "}
                <span className="font-editorial italic text-[#256fe5]">
                  chạm đỉnh.
                </span>
              </h2>
              <p className="text-sm sm:text-base text-[#4b6584] leading-relaxed max-w-xl">
                Từ lộ trình từng tuần gọn gàng, chấm Speaking ghim mốc từng giây,
                sửa Writing bằng file Word đến giữ chuỗi 3–7–21–30 ngày siêu
                vui — mọi buổi học đều đầy năng lượng tích cực!
              </p>
            </div>

            {/* 4 Interactive Credential Cards with Fun Hover Icons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {CREDENTIALS.map((item) => (
                <div
                  key={item.title}
                  className="group rounded-2xl border border-[#dce8f8] bg-white p-4 shadow-xs hover:border-[#256fe5] hover:-translate-y-1 hover:shadow-md transition-all duration-300 flex items-start gap-3"
                >
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-lg transition-transform duration-300 group-hover:scale-115 group-hover:rotate-6 ${item.tone}`}
                  >
                    {item.emoji}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-[13px] font-extrabold text-[#10243f] leading-snug">
                      {item.title}
                    </p>
                    <p className="text-[12px] font-medium text-[#5c7494] mt-1 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Playful Bottom CTA Strip */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <MagneticButton
                onClick={triggerFunBurst}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#ff9f1c] to-[#ff6b35] px-5 py-3 text-sm font-extrabold text-white shadow-lg hover:brightness-105 transition cursor-pointer"
              >
                <Sparkles className="h-4 w-4 text-[#fff3b0]" />
                Tung pháo cổ vũ lớp học ({hearts})
              </MagneticButton>

              <Link
                href={dashboardHref}
                className="btn-tangerine inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold"
              >
                {isLoggedIn ? "Mở không gian học tập" : "Tham gia lớp ngay"}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </ScrollReveal>
        </div>
      </div>
    </section>
  );
}
