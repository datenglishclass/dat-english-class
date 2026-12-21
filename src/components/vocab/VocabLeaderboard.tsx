"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { LeaderRow } from "@/lib/vocab/server";
import { VOCAB_BADGES } from "@/lib/vocab/shared";
import { LeaderLine } from "./VocabHome";
import { Avatar, BadgeMedal, SkyHeader, api, formatXu, shortName } from "./ui";

const RANGES = [
  { id: "week", label: "Tuần này" },
  { id: "month", label: "Tháng" },
  { id: "all", label: "Mọi lúc" },
] as const;

export function VocabLeaderboard({
  classId,
  teacher = false,
  classes,
  onClassChange,
  embedded = false,
}: {
  classId: string | null;
  teacher?: boolean;
  classes?: Array<{ id: string; name: string }>;
  onClassChange?: (id: string) => void;
  embedded?: boolean;
}) {
  const [range, setRange] = useState<"week" | "month" | "all">("week");
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  const [error, setError] = useState("");
  const [earned, setEarned] = useState<Map<string, string>>(new Map());
  const [myClasses, setMyClasses] = useState<Array<{ id: string; name: string }>>([]);
  const [activeClass, setActiveClass] = useState<string | null>(classId);

  const load = useCallback(async () => {
    try {
      setError("");
      setRows(null);
      const q = new URLSearchParams({ range });
      if (activeClass) q.set("class", activeClass);
      const r = await api<{ rows: LeaderRow[]; classId: string | null }>(`/api/vocab/leaderboard?${q}`);
      setRows(r.rows);
      if (!activeClass && r.classId) setActiveClass(r.classId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không tải được.");
    }
  }, [range, activeClass]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setActiveClass(classId);
  }, [classId]);

  useEffect(() => {
    if (teacher) return;
    api<{ badges: Array<{ id: string; earnedAt: string }> }>("/api/vocab/badges")
      .then((b) => setEarned(new Map(b.badges.map((x) => [x.id, x.earnedAt]))))
      .catch(() => {});
    api<{ classes: Array<{ id: string; name: string }> }>("/api/vocab/home")
      .then((h) => setMyClasses(h.classes))
      .catch(() => {});
  }, [teacher]);

  const classList = classes ?? myClasses;
  const scored = (rows ?? []).filter((r) => r.xp > 0);
  const podium = scored.slice(0, 3);
  const rest = scored.slice(3);
  const me = rows?.find((r) => r.isMe);
  const home = `/student/tu-vung${activeClass ? `?class=${encodeURIComponent(activeClass)}` : ""}`;

  return (
    <div className={embedded ? "" : "mx-auto max-w-3xl"}>
      <SkyHeader>
        <div className="flex items-center gap-2">
          {!teacher && (
            <Link href={home} aria-label="Về Đua từ vựng" className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/20 hover:bg-white/30">
              <ArrowLeft className="h-5 w-5" />
            </Link>
          )}
          <h1 className="flex-1 text-[22px] font-extrabold">Bảng thành tích</h1>
          {classList.length > 1 && (
            <label>
              <span className="sr-only">Chọn lớp</span>
              <select
                value={activeClass ?? ""}
                onChange={(e) => {
                  setActiveClass(e.target.value);
                  onClassChange?.(e.target.value);
                }}
                className="max-w-[170px] rounded-full bg-white/15 px-3 py-2 text-[13px] font-bold text-white outline-none [&>option]:text-[#10243F]"
              >
                {classList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="mt-3 flex gap-1 rounded-full bg-white/16 p-1" role="tablist" aria-label="Khoảng thời gian">
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              role="tab"
              aria-selected={range === r.id}
              onClick={() => setRange(r.id)}
              className={`min-h-9 flex-1 rounded-full text-[13px] ${range === r.id ? "bg-white font-extrabold text-[#1757BD]" : "font-semibold text-white"}`}
            >
              {r.label}
            </button>
          ))}
        </div>
        {podium.length > 0 && (
          <div className="mt-4 flex items-end justify-center gap-3">
            {[podium[1], podium[0], podium[2]].map((p, i) =>
              p ? (
                <div key={p.studentId} className={`flex w-[96px] flex-col items-center gap-1 text-center ${i === 1 ? "mb-3" : ""}`}>
                  <span className="text-[12px] font-extrabold text-white/90">#{p.rank}</span>
                  <Avatar name={p.name} color={i === 1 ? "#F5A623" : p.avatarColor} size={i === 1 ? 60 : 48} />
                  <span className="w-full truncate text-[13px] font-extrabold">{p.isMe ? "Em" : shortName(p.name)}</span>
                  <span className="text-[12px] text-white/90">{formatXu(p.xp)} xu</span>
                </div>
              ) : (
                <div key={`empty-${i}`} className="w-[96px]" />
              )
            )}
          </div>
        )}
      </SkyHeader>

      <div className="mt-4">
        {error ? (
          <p className="rounded-2xl bg-white p-4 text-center font-bold text-[#9B1F45]">{error}</p>
        ) : !rows ? (
          <div className="h-40 animate-pulse rounded-2xl bg-white" aria-busy="true" />
        ) : scored.length === 0 ? (
          <p className="rounded-2xl border border-[#DCE8F8] bg-white p-4 text-center text-[14px] text-[#4B6584]">
            Chưa ai ghi điểm trong khoảng này. {teacher ? "" : "Chơi một lượt là em lên bảng!"}
          </p>
        ) : (
          <ol className="flex flex-col gap-1.5">
            {rest.map((r) => (
              <LeaderLine key={r.studentId} row={r} />
            ))}
            {me && me.xp === 0 && !teacher && (
              <li className="rounded-xl border border-dashed border-[#9DBBE6] bg-white px-3 py-2 text-[13px] text-[#4B6584]">
                Em chưa có xu trong khoảng này — chơi một lượt để lên bảng nhé.
              </li>
            )}
          </ol>
        )}
      </div>

      {!teacher && (
        <section id="huy-hieu" className="mt-6 rounded-[24px] border border-[#DCE8F8] bg-white p-4 sm:p-5" aria-labelledby="lb-badges">
          <h2 id="lb-badges" className="text-[15px] font-extrabold text-[#10243F]">
            Huy hiệu của em · {earned.size}/{VOCAB_BADGES.length}
          </h2>
          <p className="mt-0.5 text-[13px] text-[#4B6584]">Dưới mỗi huy hiệu là cách nhận. Huy hiệu tuần được trao vào đầu tuần sau.</p>
          <div className="mt-4 grid grid-cols-3 gap-x-2 gap-y-5 sm:grid-cols-4">
            {VOCAB_BADGES.map((b) => (
              <BadgeMedal key={b.id} badge={b} earned={earned.has(b.id)} size={56} showHow />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
