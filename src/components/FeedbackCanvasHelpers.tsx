"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Clock,
  FileAudio,
  Pause,
  Play,
  Quote,
  RotateCcw,
  RotateCw,
} from "lucide-react";
import type { FeedbackAnchor } from "@/lib/types";

export function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const s = Math.floor(sec);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? "0" : ""}${rem}`;
}

export function parseTimestampToSeconds(ts: string): number | null {
  const m = /^(\d+):(\d{2})$/.exec(ts.trim());
  if (!m) return null;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

export function countWords(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).length;
}

export interface SmoothAudioHandle {
  seekToTimestamp: (ts: string) => void;
  getCurrentTimestamp: () => string;
}

interface SmoothAudioPlayerProps {
  src: string;
  fileName?: string | null;
  anchors?: FeedbackAnchor[];
  onCaptureTimestamp?: (formattedTs: string) => void;
  compact?: boolean;
}

const SPEEDS = [0.75, 1, 1.25, 1.5];

export const SmoothAudioPlayer = forwardRef<
  SmoothAudioHandle,
  SmoothAudioPlayerProps
>(function SmoothAudioPlayer(
  { src, fileName, anchors = [], onCaptureTimestamp, compact = false },
  ref
) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRate] = useState(1);
  const [pulseTs, setPulseTs] = useState<string | null>(null);

  const timestampPins = useMemo(() => {
    return anchors
      .filter((a) => a.type === "timestamp")
      .map((a) => ({
        ...a,
        seconds: parseTimestampToSeconds(a.ref),
      }))
      .filter((a) => a.seconds !== null) as Array<
      FeedbackAnchor & { seconds: number }
    >;
  }, [anchors]);

  useImperativeHandle(ref, () => ({
    seekToTimestamp(ts: string) {
      const sec = parseTimestampToSeconds(ts);
      if (sec !== null && audioRef.current) {
        audioRef.current.currentTime = sec;
        setCurrentTime(sec);
        audioRef.current.play().catch(() => {});
        setPulseTs(ts);
        containerRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
        });
        setTimeout(() => setPulseTs(null), 1600);
      }
    },
    getCurrentTimestamp() {
      return formatSeconds(audioRef.current?.currentTime ?? 0);
    },
  }));

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  }, [rate]);

  function togglePlay() {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  }

  function skip(delta: number) {
    const el = audioRef.current;
    if (!el) return;
    const next = Math.max(
      0,
      Math.min(el.duration || 0, el.currentTime + delta)
    );
    el.currentTime = next;
    setCurrentTime(next);
  }

  function handleSeek(e: React.ChangeEvent<HTMLInputElement>) {
    const val = Number(e.target.value);
    if (audioRef.current) {
      audioRef.current.currentTime = val;
    }
    setCurrentTime(val);
  }

  return (
    <div
      ref={containerRef}
      className={`rounded-2xl border transition-all duration-300 ${
        pulseTs
          ? "border-[#ff9f38] bg-[#fffaf2] shadow-md ring-2 ring-[#ff9f38]/30"
          : "border-[#cdeaea] bg-[#f2fbfb]"
      } ${compact ? "p-3 space-y-2" : "p-4 space-y-3"}`}
    >
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />

      {/* Top info + Capture timestamp CTA */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#163242] min-w-0">
          <FileAudio className="h-4 w-4 shrink-0 text-[#ff9f38]" />
          <span className="truncate">{fileName || "Bản ghi âm riêng tư"}</span>
        </span>

        {onCaptureTimestamp && (
          <button
            type="button"
            onClick={() => onCaptureTimestamp(formatSeconds(currentTime))}
            className="btn-tangerine inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[11px] font-extrabold cursor-pointer"
          >
            <Clock className="h-3.5 w-3.5" />
            Gắn mốc {formatSeconds(currentTime)}
          </button>
        )}
      </div>

      {/* Main controls + Scrubber with timestamp pins */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={playing ? "Tạm dừng" : "Phát ghi âm"}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#163242] text-white hover:bg-[#224b62] transition shadow-sm cursor-pointer"
        >
          {playing ? (
            <Pause className="h-4 w-4" />
          ) : (
            <Play className="h-4 w-4 translate-x-[1px]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => skip(-5)}
          title="Lùi 5 giây"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white border border-[#cde6e8] text-[#355464] hover:border-[#2ec4b6] hover:text-[#163242] transition cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => skip(5)}
          title="Tua 5 giây"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white border border-[#cde6e8] text-[#355464] hover:border-[#2ec4b6] hover:text-[#163242] transition cursor-pointer"
        >
          <RotateCw className="h-3.5 w-3.5" />
        </button>

        {/* Progress track with visual pins */}
        <div className="flex-1 min-w-0 space-y-1">
          <div className="relative flex items-center">
            <input
              type="range"
              min={0}
              max={duration || 100}
              step={0.1}
              value={currentTime}
              onChange={handleSeek}
              className="w-full accent-[#2ec4b6] h-1.5 rounded-full cursor-pointer"
            />
            {duration > 0 &&
              timestampPins.map((pin, idx) => {
                const pct = Math.max(
                  0,
                  Math.min(100, (pin.seconds / duration) * 100)
                );
                return (
                  <button
                    key={idx}
                    type="button"
                    title={`${pin.ref}${pin.note ? ` — ${pin.note}` : ""}`}
                    onClick={() => {
                      if (audioRef.current) {
                        audioRef.current.currentTime = pin.seconds;
                        audioRef.current.play().catch(() => {});
                      }
                    }}
                    style={{ left: `${pct}%` }}
                    className="absolute -top-1.5 -translate-x-1/2 h-3.5 w-3.5 rounded-full bg-[#ff9f38] border-2 border-white shadow hover:scale-125 transition cursor-pointer"
                  />
                );
              })}
          </div>
          <div className="flex items-center justify-between text-[11px] font-bold text-[#527182] tabular-nums">
            <span>{formatSeconds(currentTime)}</span>
            <span>{formatSeconds(duration)}</span>
          </div>
        </div>
      </div>

      {/* Speed controls + Quick timestamp jump pills */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-1">
          {SPEEDS.map((sp) => (
            <button
              key={sp}
              type="button"
              onClick={() => setRate(sp)}
              className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold transition cursor-pointer ${
                rate === sp
                  ? "bg-[#163242] text-white"
                  : "bg-white border border-[#d4ecec] text-[#527182] hover:border-[#2ec4b6]"
              }`}
            >
              {sp}x
            </button>
          ))}
        </div>

        {timestampPins.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {timestampPins.map((pin, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  if (audioRef.current) {
                    audioRef.current.currentTime = pin.seconds;
                    audioRef.current.play().catch(() => {});
                  }
                }}
                className="inline-flex items-center gap-1 rounded-full bg-[#fff3e4] border border-[#ffd8ad] px-2.5 py-0.5 text-[11px] font-extrabold text-[#c25e00] hover:bg-[#ffe8cc] transition cursor-pointer"
              >
                <Clock className="h-3 w-3" />
                {pin.ref}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
});

interface HighlightedEssayProps {
  text: string;
  anchors?: FeedbackAnchor[];
  compareAgainstText?: string;
  onQuoteSelect?: (quote: string) => void;
  compact?: boolean;
}

function renderParagraphWithHighlights(
  paragraph: string,
  quotes: FeedbackAnchor[]
) {
  if (quotes.length === 0) return paragraph;

  // Find non-overlapping matches of quote texts inside this paragraph
  const lowerP = paragraph.toLowerCase();
  const matches: Array<{
    start: number;
    end: number;
    note?: string;
  }> = [];

  for (const q of quotes) {
    const needle = q.ref.trim();
    if (needle.length < 3) continue;
    const idx = lowerP.indexOf(needle.toLowerCase());
    if (idx !== -1) {
      matches.push({ start: idx, end: idx + needle.length, note: q.note });
    }
  }

  if (matches.length === 0) return paragraph;
  matches.sort((a, b) => a.start - b.start);

  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  matches.forEach((m, i) => {
    if (m.start < cursor) return;
    if (m.start > cursor) {
      nodes.push(paragraph.slice(cursor, m.start));
    }
    nodes.push(
      <mark
        key={`hl-${i}`}
        title={m.note || "Đoạn được giáo viên trích nhận xét"}
        className="rounded-md bg-amber-200/80 px-1 py-0.5 text-[#163242] ring-1 ring-amber-300/90"
      >
        {paragraph.slice(m.start, m.end)}
      </mark>
    );
    cursor = m.end;
  });

  if (cursor < paragraph.length) {
    nodes.push(paragraph.slice(cursor));
  }
  return nodes;
}

export function HighlightedEssay({
  text,
  anchors = [],
  compareAgainstText,
  onQuoteSelect,
  compact = false,
}: HighlightedEssayProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [selectedSnippet, setSelectedSnippet] = useState("");

  const paragraphs = useMemo(
    () =>
      text
        .split(/\n+/)
        .map((p) => p.trim())
        .filter(Boolean),
    [text]
  );

  const baselineParagraphs = useMemo(
    () =>
      compareAgainstText
        ? compareAgainstText
            .split(/\n+/)
            .map((p) => p.trim())
            .filter(Boolean)
        : null,
    [compareAgainstText]
  );

  const quotes = useMemo(
    () => anchors.filter((a) => a.type === "quote"),
    [anchors]
  );

  const matchedQuoteCount = useMemo(() => {
    const lowerText = text.toLowerCase();
    return quotes.filter(
      (q) => q.ref.trim().length >= 3 && lowerText.includes(q.ref.trim().toLowerCase())
    ).length;
  }, [text, quotes]);

  const words = useMemo(() => countWords(text), [text]);

  function handleMouseUp() {
    if (!onQuoteSelect) return;
    const sel = window.getSelection();
    const raw = sel?.toString().trim() || "";
    if (
      raw.length >= 4 &&
      sel?.anchorNode &&
      containerRef.current?.contains(sel.anchorNode)
    ) {
      setSelectedSnippet(raw);
    } else {
      setSelectedSnippet("");
    }
  }

  return (
    <div className="space-y-2">
      {/* Subtle essay meta bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[11px] font-bold text-[#527182]">
          <span className="rounded-full bg-[#eef9f9] border border-[#d2ecec] px-2.5 py-0.5 text-[#0f766e]">
            {words} từ · {paragraphs.length} đoạn
          </span>
          {matchedQuoteCount > 0 && (
            <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-amber-800">
              {matchedQuoteCount} câu đang tô sáng
            </span>
          )}
        </div>

        {onQuoteSelect && !selectedSnippet && (
          <span className="text-[11px] text-[#6b8796]">
            Bôi đen bất kỳ câu nào để trích nhận xét nhanh
          </span>
        )}
      </div>

      {/* Instant floating quote bar when teacher highlights text */}
      {onQuoteSelect && selectedSnippet && (
        <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#163242] px-3.5 py-2 text-xs text-white shadow-md">
          <p className="truncate text-white/90">
            <Quote className="inline h-3.5 w-3.5 mr-1 text-[#ff9f38]" />“
            {selectedSnippet}”
          </p>
          <button
            type="button"
            onClick={() => {
              onQuoteSelect(selectedSnippet);
              setSelectedSnippet("");
              window.getSelection()?.removeAllRanges();
            }}
            className="btn-tangerine shrink-0 rounded-full px-3 py-1 text-[11px] font-extrabold cursor-pointer"
          >
            Trích vào Chỗ cần sửa
          </button>
        </div>
      )}

      {/* Essay Canvas */}
      <div
        ref={containerRef}
        onMouseUp={handleMouseUp}
        className={`rounded-2xl border border-[#d8eeee] bg-white space-y-3 ${
          compact ? "p-3.5 text-xs" : "p-5 text-[14.5px]"
        } leading-7 text-[#163242]`}
      >
        {paragraphs.map((p, idx) => {
          const isModified =
            baselineParagraphs !== null &&
            baselineParagraphs[idx] !== p;
          return (
            <div
              key={idx}
              className={`group relative rounded-xl transition ${
                isModified
                  ? "bg-teal-50/60 border border-teal-200/80 p-3 -mx-1"
                  : ""
              }`}
            >
              <div className="flex items-start gap-2.5">
                <span className="mt-1 shrink-0 select-none rounded-md bg-[#eef9f9] px-1.5 py-0.5 text-[10px] font-extrabold text-[#5c7b8c]">
                  P{idx + 1}
                </span>
                <p className="flex-1">
                  {renderParagraphWithHighlights(p, quotes)}
                </p>
              </div>
              {isModified && (
                <span className="mt-1.5 ml-8 inline-block rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-extrabold text-teal-800">
                  Đoạn đã chỉnh sửa so với V1
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
