"use client";

import { useEffect, useState } from "react";
import { Headphones, Layers, Link2, ListChecks, Lock, PencilLine, Plane, RotateCcw, Shuffle, Volume2, VolumeX, type LucideIcon } from "lucide-react";
import { BADGE_TONES, type VocabBadgeDef } from "@/lib/vocab/shared";

const GAME_ICONS: Record<string, LucideIcon> = {
  flash: Layers,
  mcq: ListChecks,
  match: Link2,
  listen: Headphones,
  anagram: Shuffle,
  gap: PencilLine,
  race: Plane,
  review: RotateCcw,
};

/** Tinted square with the game's icon, used on every game tile. */
export function GameIcon({ id, tint, muted = false }: { id: string; tint: string; muted?: boolean }) {
  const Icon = GAME_ICONS[id] ?? Layers;
  return (
    <span
      className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px]"
      style={{ background: muted ? "#EEF3FA" : tint, color: muted ? "#8396AE" : "#10243F" }}
      aria-hidden="true"
    >
      <Icon className="h-[17px] w-[17px]" strokeWidth={2.2} />
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Sky header                                                          */
/* ------------------------------------------------------------------ */

export function SkyHeader({
  children,
  className = "",
  overlap = false,
}: {
  children: React.ReactNode;
  className?: string;
  overlap?: boolean;
}) {
  return (
    <div
      className={`vocab-sky rounded-[28px] px-5 pt-5 text-white sm:px-7 sm:pt-6 ${
        overlap ? "pb-16" : "pb-5 sm:pb-6"
      } ${className}`}
    >
      {children}
    </div>
  );
}

export function Chip({ children, tone = "glass" }: { children: React.ReactNode; tone?: "glass" | "gold" }) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-extrabold ${
        tone === "gold" ? "bg-[#F5A623] text-[#10243F]" : "bg-white/20 text-white"
      }`}
    >
      {children}
    </span>
  );
}

export function ProgressBar({ value, total, tone = "green" }: { value: number; total: number; tone?: "green" | "blue" }) {
  const pct = total > 0 ? Math.min(100, Math.round((value / total) * 100)) : 0;
  return (
    <div
      className="h-2.5 overflow-hidden rounded-full bg-[#E3EDFB]"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={value}
    >
      <div
        className={`h-full rounded-full transition-[width] duration-500 ${tone === "green" ? "bg-[#2EB872]" : "bg-[#226CE0]"}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function Avatar({ name, color, size = 36 }: { name: string; color: string; size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full border-[3px] border-white font-extrabold text-[#10243F]"
      style={{ width: size, height: size, background: color || "#BFD7FF", fontSize: Math.max(12, size * 0.38) }}
      aria-hidden="true"
    >
      {name.trim().slice(0, 1).toUpperCase()}
    </span>
  );
}

export function PlaneIcon({ color = "#fff", size = 18 }: { color?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color} stroke="#10243F" strokeWidth="1.2" aria-hidden="true">
      <path d="M2 11 22 3l-6 18-4-7-10-3z" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Badges                                                              */
/* ------------------------------------------------------------------ */

export function BadgeMedal({
  badge,
  earned,
  size = 56,
  showName = true,
  showHow = false,
}: {
  badge: VocabBadgeDef;
  earned: boolean;
  size?: number;
  showName?: boolean;
  showHow?: boolean;
}) {
  const tone = BADGE_TONES[badge.tone];
  return (
    <div className="flex flex-col items-center gap-1.5 text-center" title={`${badge.name}: ${badge.how}`}>
      <div
        className={`relative flex items-center justify-center rounded-full font-extrabold ${earned ? "" : "grayscale opacity-45"}`}
        style={{
          width: size,
          height: size,
          background: tone.bg,
          color: tone.ink,
          boxShadow: "inset 0 0 0 4px #fff, 0 0 0 1px #CFE0F7",
          fontSize: badge.code.length > 3 ? size * 0.24 : size * 0.3,
        }}
      >
        {badge.code}
        {!earned && (
          <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#4B6584] shadow-sm">
            <Lock className="h-3 w-3" aria-hidden="true" />
          </span>
        )}
      </div>
      {showName && <span className="text-[12px] font-bold leading-tight text-[#10243F]">{badge.name}</span>}
      {showHow && <span className="text-[12px] leading-tight text-[#4B6584]">{badge.how}</span>}
      <span className="sr-only">{earned ? "Đã đạt" : "Chưa đạt"}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Confetti                                                            */
/* ------------------------------------------------------------------ */

const CONFETTI_COLORS = ["#F5A623", "#2EB872", "#226CE0", "#FF6F9A", "#7C5CFF", "#7CB6FF"];

export function Confetti({ burst }: { burst: number }) {
  const [pieces, setPieces] = useState<Array<{ id: string; left: number; dx: number; delay: number; color: string }>>([]);
  useEffect(() => {
    if (!burst) return;
    const list = Array.from({ length: 70 }, (_, i) => ({
      id: `${burst}-${i}`,
      left: Math.random() * 100,
      dx: (Math.random() - 0.5) * 240,
      delay: Math.random() * 0.6,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    }));
    setPieces(list);
    const t = window.setTimeout(() => setPieces([]), 3400);
    return () => window.clearTimeout(t);
  }, [burst]);
  if (pieces.length === 0) return null;
  return (
    <div aria-hidden="true">
      {pieces.map((p) => (
        <span
          key={p.id}
          className="vocab-confetti-piece"
          style={{ left: `${p.left}%`, background: p.color, animationDelay: `${p.delay}s`, ["--dx" as string]: `${p.dx}px` }}
        />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Sound effects (WebAudio, no files) and pronunciation (speech)       */
/* ------------------------------------------------------------------ */

let audioCtx: AudioContext | null = null;
const MUTE_KEY = "dat-vocab-mute";

export function isMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = "sine", gain = 0.12) {
  if (!audioCtx) return;
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  const t0 = audioCtx.currentTime + start;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(audioCtx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

export function sfx(kind: "ok" | "bad" | "combo" | "win" | "tap") {
  if (typeof window === "undefined" || isMuted()) return;
  try {
    audioCtx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (audioCtx.state === "suspended") void audioCtx.resume();
    if (kind === "ok") {
      tone(660, 0, 0.12, "triangle");
      tone(990, 0.08, 0.16, "triangle");
    } else if (kind === "bad") {
      tone(220, 0, 0.22, "sawtooth", 0.06);
    } else if (kind === "combo") {
      [660, 880, 1100].forEach((f, i) => tone(f, i * 0.06, 0.14, "triangle"));
    } else if (kind === "win") {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.3, "triangle"));
    } else {
      tone(520, 0, 0.05, "square", 0.04);
    }
  } catch {
    /* no audio on this device */
  }
}

export function MuteButton() {
  const [muted, setMuted] = useState(false);
  useEffect(() => setMuted(isMuted()), []);
  return (
    <button
      type="button"
      onClick={() => {
        const next = !muted;
        setMuted(next);
        try {
          localStorage.setItem(MUTE_KEY, next ? "1" : "0");
        } catch {
          /* private mode */
        }
      }}
      aria-label={muted ? "Bật âm thanh" : "Tắt âm thanh"}
      className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/20 text-white hover:bg-white/30"
    >
      {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
    </button>
  );
}

export function canSpeak(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function speak(text: string, slow = false): boolean {
  if (!canSpeak()) return false;
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  const voices = synth.getVoices();
  const voice =
    voices.find((v) => /en[-_]US/i.test(v.lang) && /google|natural|samantha|aria|jenny/i.test(v.name)) ||
    voices.find((v) => /en[-_](US|GB)/i.test(v.lang));
  if (voice) u.voice = voice;
  u.rate = slow ? 0.6 : 0.9;
  synth.speak(u);
  return true;
}

export function SpeakButton({ text, className = "", label }: { text: string; className?: string; label?: string }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        speak(text);
      }}
      aria-label={label ?? `Nghe "${text}"`}
      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#DCE8F8] bg-white text-[#1757BD] hover:border-[#226CE0] ${className}`}
    >
      <Volume2 className="h-[18px] w-[18px]" />
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

export function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** "Nguyễn Thùy Linh" → "Thùy Linh": Vietnamese given name, short enough for podiums and race lanes. */
export function shortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.length >= 3 ? parts.slice(-2).join(" ") : name.trim();
}

export function formatXu(n: number): string {
  return n.toLocaleString("vi-VN");
}

export function Toast({ text, onDone }: { text: string; onDone: () => void }) {
  useEffect(() => {
    const t = window.setTimeout(onDone, 3200);
    return () => window.clearTimeout(t);
  }, [text, onDone]);
  return (
    <div role="status" className="pointer-events-none fixed left-1/2 top-24 z-50 w-max max-w-[90vw] -translate-x-1/2 rounded-full bg-[#10243F] px-5 py-3 text-center text-sm font-bold text-white shadow-lg">
      {text}
    </div>
  );
}

/** An error answer from the server; a dropped connection throws a plain TypeError instead. */
export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    cache: "no-store",
    ...init,
    headers: init?.body ? { "Content-Type": "application/json", ...(init.headers ?? {}) } : init?.headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error || "Có lỗi, thử lại sau nhé.");
  return data as T;
}
