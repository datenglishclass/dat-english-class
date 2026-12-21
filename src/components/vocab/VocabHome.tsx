"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Flame, Plus, RotateCcw, Trophy, Users } from "lucide-react";
import type { LeaderRow, VocabSetSummary } from "@/lib/vocab/server";
import { ON_TIME_XP, VOCAB_BADGES, VOCAB_GAMES } from "@/lib/vocab/shared";
import { Avatar, BadgeMedal, Chip, GameIcon, ProgressBar, SkyHeader, api, formatXu } from "./ui";

type HomeData = {
  classes: Array<{ id: string; name: string }>;
  classId: string | null;
  stats: {
    xpTotal: number;
    xpWeek: number;
    rankWeek: number | null;
    classSize: number;
    streak: number;
    playedToday: boolean;
    mastered: number;
    badges: number;
    badgesTotal: number;
    due: number;
  };
  classSets: VocabSetSummary[];
  sharedSets: VocabSetSummary[];
  mySets: VocabSetSummary[];
};

export function playHref(setId: string, game: string, classId: string | null) {
  const q = new URLSearchParams({ game });
  if (setId) q.set("set", setId);
  if (classId) q.set("class", classId);
  return `/student/tu-vung/choi?${q.toString()}`;
}

export function setHref(setId: string, classId: string | null) {
  return `/student/tu-vung/bo-tu/${setId}${classId ? `?class=${encodeURIComponent(classId)}` : ""}`;
}

export function VocabHome({ initialClass }: { initialClass: string | null }) {
  const router = useRouter();
  const [data, setData] = useState<HomeData | null>(null);
  const [error, setError] = useState("");
  const [board, setBoard] = useState<LeaderRow[]>([]);
  const [earned, setEarned] = useState<Set<string>>(new Set());

  const load = useCallback(async (classId: string | null) => {
    try {
      setError("");
      const q = classId ? `?class=${encodeURIComponent(classId)}` : "";
      const home = await api<HomeData>(`/api/vocab/home${q}`);
      setData(home);
      if (home.classId) {
        const lb = await api<{ rows: LeaderRow[] }>(`/api/vocab/leaderboard?range=week&class=${encodeURIComponent(home.classId)}`);
        setBoard(lb.rows);
      }
      const b = await api<{ badges: Array<{ id: string }> }>("/api/vocab/badges");
      setEarned(new Set(b.badges.map((x) => x.id)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không tải được.");
    }
  }, []);

  useEffect(() => {
    void load(initialClass);
  }, [load, initialClass]);

  if (error) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-[#F5C2C7] bg-white p-6 text-center">
        <p className="font-bold text-[#9B1F45]">{error}</p>
        <button type="button" onClick={() => load(initialClass)} className="btn-primary-sm mt-4">
          Thử lại
        </button>
      </div>
    );
  }
  if (!data) return <HomeSkeleton />;

  const { stats, classId } = data;
  const className = data.classes.find((c) => c.id === classId)?.name ?? "";
  const featured = data.classSets[0];
  const top = board.filter((r) => r.xp > 0).slice(0, 5);
  const me = board.find((r) => r.isMe);
  const badgePreview = [...VOCAB_BADGES].sort((a, b) => Number(earned.has(b.id)) - Number(earned.has(a.id))).slice(0, 8);

  return (
    <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[minmax(0,1fr)_330px]">
      <div className="min-w-0">
        <SkyHeader overlap>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              {data.classes.length > 1 ? (
                <label className="block text-[12px] font-semibold text-white/85">
                  <span className="sr-only">Chọn lớp</span>
                  <select
                    value={classId ?? ""}
                    onChange={(e) => router.replace(`/student/tu-vung?class=${encodeURIComponent(e.target.value)}`)}
                    className="max-w-[220px] rounded-full bg-white/15 px-2 py-1 text-[12px] font-bold text-white outline-none [&>option]:text-[#10243F]"
                  >
                    {data.classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <span className="block text-[12px] font-semibold text-white/85">{className || "Chưa vào lớp nào"}</span>
              )}
              <h1 className="mt-1 text-[26px] font-extrabold leading-tight sm:text-3xl">Đua từ vựng</h1>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Chip>
                <Flame className="h-4 w-4" aria-hidden="true" />
                {stats.streak} ngày
              </Chip>
              <Chip tone="gold">{formatXu(stats.xpTotal)} xu</Chip>
            </div>
          </div>
        </SkyHeader>

        {/* Featured: the newest set from the teacher */}
        <div className="relative mx-3 -mt-12 rounded-[24px] bg-white p-4 shadow-[0_12px_28px_-14px_rgba(16,36,63,.35)] sm:mx-5 sm:p-5">
          {featured ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-extrabold tracking-wider text-[#1757BD]">
                  BỘ TỪ MỚI{featured.note ? ` · ${featured.note.toUpperCase()}` : ""}
                </span>
                {featured.mastered < featured.itemCount && (
                  <span className="rounded-full bg-[#FFF4DE] px-2 py-0.5 text-[12px] font-extrabold text-[#9A5B00]">Mới</span>
                )}
              </div>
              <h2 className="vocab-word text-[28px] leading-tight text-[#10243F]">{featured.title}</h2>
              <p className="text-[13px] text-[#4B6584]">
                {featured.itemCount} từ · đã thuộc {featured.mastered}/{featured.itemCount}
                {featured.due > 0 ? ` · ${featured.due} từ cần ôn` : ""}
              </p>
              <ProgressBar value={featured.mastered} total={featured.itemCount} />
              <div className="mt-1 grid grid-cols-2 gap-2">
                <Link href={playHref(featured.id, "flash", classId)} className="btn-mint flex items-center justify-center rounded-full px-4 text-[15px] font-extrabold">
                  Học thẻ trước
                </Link>
                <Link href={playHref(featured.id, featured.itemCount >= 4 ? "race" : "mcq", classId)} className="btn-tangerine flex items-center justify-center rounded-full px-4 text-[15px] font-extrabold">
                  Vào đua ngay
                </Link>
              </div>
            </div>
          ) : (
            <div className="py-2 text-center">
              <p className="font-extrabold text-[#10243F]">Lớp chưa có bộ từ nào</p>
              <p className="mt-1 text-[13px] text-[#4B6584]">Sau buổi học, thầy cô sẽ nạp từ mới ở đây. Trong lúc chờ, em tự tạo bộ từ của mình nhé.</p>
            </div>
          )}
        </div>

        {stats.due > 0 && (
          <Link
            href={playHref("", "review", classId)}
            className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-[#F5C66B] bg-[#FFF4DE] px-4 py-3"
          >
            <span className="flex items-center gap-3">
              <RotateCcw className="h-5 w-5 text-[#9A5B00]" aria-hidden="true" />
              <span>
                <span className="block text-[15px] font-extrabold text-[#7A4A00]">{stats.due} từ đến hạn ôn</span>
                <span className="block text-[12px] text-[#7A4A00]">Ôn đúng lúc sắp quên là nhớ lâu nhất · +{ON_TIME_XP} xu mỗi từ ôn đúng hẹn</span>
              </span>
            </span>
            <span className="rounded-full bg-[#7A4A00] px-3 py-1.5 text-[13px] font-extrabold text-white">Ôn ngay</span>
          </Link>
        )}

        {featured && (
          <section className="mt-5 px-1" aria-labelledby="vh-games">
            <h2 id="vh-games" className="mb-2.5 text-[13px] font-extrabold tracking-wider text-[#4B6584]">
              CHỌN TRÒ · {featured.title.toUpperCase()}
            </h2>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {VOCAB_GAMES.map((g) => (
                <Link
                  key={g.id}
                  href={playHref(featured.id, g.id, classId)}
                  className="flex min-h-[60px] items-center gap-2.5 rounded-2xl border border-[#DCE8F8] bg-white px-3 py-2.5 transition hover:-translate-y-0.5 hover:border-[#226CE0]"
                >
                  <GameIcon id={g.id} tint={g.tint} />
                  <span className="min-w-0">
                    <span className="block text-[14px] font-extrabold text-[#10243F]">{g.name}</span>
                    <span className="block text-[12px] text-[#4B6584]">{g.sub}</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        <SetList title="Bộ từ của lớp" sets={data.classSets.slice(featured ? 1 : 0)} classId={classId} empty={featured ? "" : "Chưa có bộ từ nào."} />
        <SetList title="Bạn cùng lớp chia sẻ" sets={data.sharedSets} classId={classId} showOwner empty="" />

        <section className="mt-6 px-1" aria-labelledby="vh-mine">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 id="vh-mine" className="text-[13px] font-extrabold tracking-wider text-[#4B6584]">
              BỘ TỪ CỦA EM
            </h2>
            <Link
              href={`/student/tu-vung/bo-tu/moi${classId ? `?class=${encodeURIComponent(classId)}` : ""}`}
              className="inline-flex min-h-10 items-center gap-1 rounded-full px-3 text-[14px] font-extrabold text-[#1757BD] hover:bg-[#E8F1FF]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" /> Tạo bộ
            </Link>
          </div>
          {data.mySets.length === 0 ? (
            <Link
              href={`/student/tu-vung/bo-tu/moi${classId ? `?class=${encodeURIComponent(classId)}` : ""}`}
              className="block rounded-2xl border border-dashed border-[#9DBBE6] bg-white px-4 py-4 text-center"
            >
              <span className="block text-[14px] font-extrabold text-[#10243F]">Tạo bộ từ riêng của em</span>
              <span className="mt-0.5 block text-[12px] text-[#4B6584]">Từ hay gặp trong bài đọc, phim, bài hát… Chơi được đủ 7 trò.</span>
            </Link>
          ) : (
            <SetCards sets={data.mySets} classId={classId} />
          )}
        </section>
      </div>

      {/* Side column: week standings + badges */}
      <aside className="flex min-w-0 flex-col gap-4">
        <div className="rounded-[24px] border border-[#DCE8F8] bg-white p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-[15px] font-extrabold text-[#10243F]">
              <Trophy className="h-[18px] w-[18px] text-[#F5A623]" aria-hidden="true" />
              Đua top tuần này
            </h2>
            <Link href={`/student/tu-vung/bang-xep-hang${classId ? `?class=${encodeURIComponent(classId)}` : ""}`} className="inline-flex min-h-10 items-center text-[13px] font-extrabold text-[#1757BD]">
              Xem hết <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
          <div className="mb-3 grid grid-cols-3 gap-2 text-center">
            <Stat label="Hạng tuần" value={stats.rankWeek ? `#${stats.rankWeek}` : "—"} />
            <Stat label="Xu tuần" value={formatXu(stats.xpWeek)} />
            <Stat label="Đã thuộc" value={String(stats.mastered)} />
          </div>
          {top.length === 0 ? (
            <p className="rounded-2xl bg-[#F3F8FF] px-3 py-3 text-[13px] text-[#4B6584]">Tuần này chưa ai ghi điểm. Chơi một lượt là em lên đầu bảng!</p>
          ) : (
            <ol className="flex flex-col gap-1.5">
              {top.map((r) => (
                <LeaderLine key={r.studentId} row={r} />
              ))}
              {me && !top.some((r) => r.isMe) && me.xp > 0 && <LeaderLine row={me} />}
            </ol>
          )}
        </div>

        <div className="rounded-[24px] border border-[#DCE8F8] bg-white p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[15px] font-extrabold text-[#10243F]">
              Huy hiệu · {stats.badges}/{stats.badgesTotal}
            </h2>
            <Link href={`/student/tu-vung/bang-xep-hang${classId ? `?class=${encodeURIComponent(classId)}` : ""}#huy-hieu`} className="inline-flex min-h-10 items-center text-[13px] font-extrabold text-[#1757BD]">
              Tất cả <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
          <div className="grid grid-cols-4 gap-x-2 gap-y-3">
            {badgePreview.map((b) => (
              <BadgeMedal key={b.id} badge={b} earned={earned.has(b.id)} size={48} />
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-[#F3F8FF] px-2 py-2">
      <div className="text-[17px] font-extrabold text-[#10243F]">{value}</div>
      <div className="text-[12px] text-[#4B6584]">{label}</div>
    </div>
  );
}

export function LeaderLine({ row }: { row: LeaderRow }) {
  return (
    <li
      className={`flex items-center gap-2.5 rounded-xl border px-2.5 py-1.5 ${
        row.isMe ? "border-[#9DBBE6] bg-[#E8F1FF]" : "border-[#EEF3FA] bg-white"
      }`}
    >
      <span className="w-6 text-center text-[13px] font-extrabold text-[#4B6584]">{row.rank}</span>
      <Avatar name={row.name} color={row.avatarColor} size={30} />
      <span className="min-w-0 flex-1 truncate text-[14px] font-bold text-[#10243F]">
        {row.isMe ? `${row.name} (em)` : row.name}
      </span>
      <span className="text-[14px] font-extrabold text-[#1757BD]">{formatXu(row.xp)}</span>
    </li>
  );
}

function SetList({
  title,
  sets,
  classId,
  showOwner = false,
  empty,
}: {
  title: string;
  sets: VocabSetSummary[];
  classId: string | null;
  showOwner?: boolean;
  empty: string;
}) {
  if (sets.length === 0 && !empty) return null;
  return (
    <section className="mt-6 px-1">
      <h2 className="mb-2.5 flex items-center gap-1.5 text-[13px] font-extrabold tracking-wider text-[#4B6584]">
        {showOwner && <Users className="h-4 w-4" aria-hidden="true" />}
        {title.toUpperCase()}
      </h2>
      {sets.length === 0 ? <p className="text-[13px] text-[#4B6584]">{empty}</p> : <SetCards sets={sets} classId={classId} showOwner={showOwner} />}
    </section>
  );
}

function SetCards({ sets, classId, showOwner = false }: { sets: VocabSetSummary[]; classId: string | null; showOwner?: boolean }) {
  return (
    <div className="grid gap-2.5 sm:grid-cols-2">
      {sets.map((s) => (
        <Link
          key={s.id}
          href={setHref(s.id, classId)}
          className="flex flex-col gap-2 rounded-2xl border border-[#DCE8F8] bg-white px-4 py-3 transition hover:border-[#226CE0]"
        >
          <span className="flex items-start justify-between gap-2">
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-extrabold text-[#10243F]">{s.title}</span>
              <span className="block truncate text-[12px] text-[#4B6584]">
                {showOwner ? `của ${s.ownerName} · ` : s.note ? `${s.note} · ` : ""}
                {s.itemCount} từ · thuộc {s.mastered}
              </span>
            </span>
            {s.due > 0 && (
              <span className="shrink-0 rounded-full bg-[#FFF4DE] px-2 py-0.5 text-[12px] font-bold text-[#9A5B00]">{s.due} từ cần ôn</span>
            )}
            {s.kind === "personal" && s.shared && !showOwner && (
              <span className="shrink-0 rounded-full bg-[#E5F8EE] px-2 py-0.5 text-[12px] font-bold text-[#11663D]">Đã chia sẻ</span>
            )}
          </span>
          <ProgressBar value={s.mastered} total={s.itemCount} />
        </Link>
      ))}
    </div>
  );
}

function HomeSkeleton() {
  return (
    <div className="mx-auto max-w-5xl animate-pulse" aria-busy="true" aria-label="Đang tải">
      <div className="vocab-sky h-36 rounded-[28px]" />
      <div className="mx-5 -mt-12 h-44 rounded-[24px] bg-white shadow" />
      <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-[60px] rounded-2xl bg-white" />
        ))}
      </div>
    </div>
  );
}
