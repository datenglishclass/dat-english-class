"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CalendarClock, Pencil, Trash2 } from "lucide-react";
import type { VocabItem, VocabSetSummary } from "@/lib/vocab/server";
import { LEITNER_DAYS, MASTERED_BOX, MAX_BOX, VOCAB_GAMES, dueLabel } from "@/lib/vocab/shared";
import { askConfirm } from "@/components/ConfirmDialog";
import { gameAvailability } from "./VocabPlay";
import { playHref } from "./VocabHome";
import { GameIcon, ProgressBar, SkyHeader, SpeakButton, Toast, api } from "./ui";

type Detail = { set: VocabSetSummary & { canEdit: boolean }; items: VocabItem[]; classId: string | null };

export function boxLabel(box: number): { text: string; cls: string } {
  if (box >= MASTERED_BOX) return { text: "Đã thuộc", cls: "bg-[#E5F8EE] text-[#11663D]" };
  if (box >= 1) return { text: "Đang học", cls: "bg-[#FFF4DE] text-[#7A4A00]" };
  return { text: "Mới", cls: "bg-[#EEF5FF] text-[#1757BD]" };
}

/** Five dots: how far up the Leitner boxes a word is. */
function BoxDots({ box }: { box: number }) {
  return (
    <span className="flex gap-0.5" role="img" aria-label={`Hộp ${box}/${MAX_BOX}`}>
      {Array.from({ length: MAX_BOX }, (_, i) => (
        <span key={i} className={`h-1.5 w-2.5 rounded-full ${i < box ? (box >= MASTERED_BOX ? "bg-[#2EB872]" : "bg-[#F5A524]") : "bg-[#DCE8F8]"}`} />
      ))}
    </span>
  );
}

const INTERVALS = LEITNER_DAYS.slice(1).join(" → ");

export function VocabSetView({ setId, classId, meId }: { setId: string; classId: string | null; meId: string }) {
  const router = useRouter();
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const q = classId ? `?class=${encodeURIComponent(classId)}` : "";
      setData(await api<Detail>(`/api/vocab/sets/${encodeURIComponent(setId)}${q}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không tải được.");
    }
  }, [setId, classId]);

  useEffect(() => {
    void load();
  }, [load]);

  const avail = useMemo(() => gameAvailability(data?.items ?? []), [data]);
  const home = `/student/tu-vung${classId ? `?class=${encodeURIComponent(classId)}` : ""}`;

  if (error) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-[#DCE8F8] bg-white p-6 text-center">
        <p className="font-bold text-[#10243F]">{error}</p>
        <Link href={home} className="btn-primary-sm mt-4">
          Về Đua từ vựng
        </Link>
      </div>
    );
  }
  if (!data) return <div className="vocab-sky mx-auto h-40 max-w-3xl animate-pulse rounded-[28px]" aria-busy="true" />;

  const { set, items } = data;
  const mine = set.kind === "personal" && set.ownerId === meId;
  const whose = set.kind === "class" ? "Bộ từ của lớp" : mine ? "Bộ từ của em" : `Bộ từ của ${set.ownerName}`;

  const toggleShare = async () => {
    setBusy(true);
    try {
      const r = await api<{ newBadges: Array<{ name: string }> }>(`/api/vocab/sets/${set.id}`, {
        method: "PATCH",
        body: JSON.stringify({ shared: !set.shared }),
      });
      setToast(r.newBadges.length ? `Huy hiệu mới: ${r.newBadges.map((b) => b.name).join(", ")}` : !set.shared ? "Đã chia sẻ cho lớp" : "Đã thôi chia sẻ");
      await load();
    } catch (e) {
      setToast(e instanceof Error ? e.message : "Không lưu được.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const ok = await askConfirm({
      title: `Xóa bộ "${set.title}"?`,
      message: "Bộ từ và tiến độ học của nó sẽ mất. Xu đã nhận vẫn giữ nguyên.",
      confirmLabel: "Xóa bộ từ",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await api(`/api/vocab/sets/${set.id}`, { method: "DELETE" });
      router.push(home);
    } catch (e) {
      setToast(e instanceof Error ? e.message : "Không xóa được.");
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <SkyHeader>
        <div className="flex items-center gap-2">
          <Link href={home} aria-label="Về Đua từ vựng" className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/20 hover:bg-white/30">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <span className="text-[12px] font-extrabold tracking-wider text-white/90">{whose.toUpperCase()}</span>
        </div>
        <h1 className="vocab-word mt-2 text-[32px] leading-tight">{set.title}</h1>
        {set.note && <p className="text-[14px] text-white/90">{set.note}</p>}
        <div className="mt-3 rounded-2xl bg-white/15 px-3 py-2.5">
          <p className="mb-1.5 text-[13px] font-bold">
            {set.itemCount} từ · đã thuộc {set.mastered}/{set.itemCount}
            {set.due > 0 ? ` · ${set.due} từ đến hạn ôn` : ""}
          </p>
          <ProgressBar value={set.mastered} total={set.itemCount} />
        </div>
      </SkyHeader>

      {mine && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-[#DCE8F8] bg-white px-4 py-3">
          {set.classId ? (
            <label className="flex min-h-10 flex-1 cursor-pointer items-center gap-3">
              <input type="checkbox" checked={set.shared} disabled={busy} onChange={toggleShare} className="h-5 w-5 accent-[#2EB872]" />
              <span>
                <span className="block text-[14px] font-extrabold text-[#10243F]">Chia sẻ cho lớp</span>
                <span className="block text-[12px] text-[#4B6584]">Bạn cùng lớp thấy và chơi được bộ này</span>
              </span>
            </label>
          ) : (
            <span className="flex-1 text-[13px] text-[#4B6584]">Em chưa vào lớp nào nên chưa chia sẻ được.</span>
          )}
          <Link href={`/student/tu-vung/bo-tu/${set.id}/sua${classId ? `?class=${encodeURIComponent(classId)}` : ""}`} className="btn-ghost-sm">
            <Pencil className="h-4 w-4" aria-hidden="true" /> Sửa
          </Link>
          <button type="button" onClick={remove} className="btn-ghost-sm text-[#9B1F45]">
            <Trash2 className="h-4 w-4" aria-hidden="true" /> Xóa
          </button>
        </div>
      )}

      {set.due > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl border border-[#F5C66B] bg-[#FFF8EA] px-4 py-3">
          <CalendarClock className="h-6 w-6 shrink-0 text-[#9A5B00]" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-extrabold text-[#7A4A00]">Hôm nay có {set.due} từ đến hạn ôn</span>
            <span className="block text-[13px] text-[#7A4A00]">Trò nào cũng hỏi những từ này trước. Ôn đúng hẹn được thêm xu.</span>
          </span>
          <Link href={playHref(set.id, avail.mcq ? "flash" : "mcq", classId)} className="btn-tangerine rounded-full px-5 text-[14px] font-extrabold">
            Ôn ngay
          </Link>
        </div>
      )}

      <section className="mt-5" aria-labelledby="sv-games">
        <h2 id="sv-games" className="mb-2.5 px-1 text-[13px] font-extrabold tracking-wider text-[#4B6584]">
          CHỌN TRÒ
        </h2>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {VOCAB_GAMES.map((g) => {
            const why = avail[g.id];
            const inner = (
              <>
                <GameIcon id={g.id} tint={g.tint} muted={!!why} />
                <span className="min-w-0">
                  <span className="block text-[14px] font-extrabold">{g.name}</span>
                  <span className="block text-[12px] text-[#4B6584]">{why ?? g.sub}</span>
                </span>
              </>
            );
            return why ? (
              <div key={g.id} aria-disabled="true" className="flex min-h-[60px] items-center gap-2.5 rounded-2xl border border-[#EEF3FA] bg-[#F7FAFF] px-3 py-2.5 text-[#8396AE]">
                {inner}
              </div>
            ) : (
              <Link key={g.id} href={playHref(set.id, g.id, classId)} className="flex min-h-[60px] items-center gap-2.5 rounded-2xl border border-[#DCE8F8] bg-white px-3 py-2.5 text-[#10243F] transition hover:-translate-y-0.5 hover:border-[#226CE0]">
                {inner}
              </Link>
            );
          })}
        </div>
      </section>

      <section className="mt-6" aria-labelledby="sv-words">
        <h2 id="sv-words" className="mb-2.5 px-1 text-[13px] font-extrabold tracking-wider text-[#4B6584]">
          DANH SÁCH TỪ
        </h2>
        <p className="mb-2.5 px-1 text-[13px] text-[#4B6584]">
          Mỗi từ có {MAX_BOX} hộp. Trả lời đúng vào ngày hẹn thì từ lên một hộp và lần ôn sau giãn ra ({INTERVALS} ngày).
          Trả lời sai thì về hộp 1, ôn lại ngày mai (riêng Đua 60 giây thì không bị tụt). Lật thẻ giúp em làm quen từ mới, còn muốn lên hộp tiếp thì chơi trò có câu hỏi. Từ ở hộp {MASTERED_BOX} trở lên là đã thuộc.
        </p>
        <ul className="flex flex-col gap-2">
          {items.map((it) => {
            const nowIso = new Date().toISOString();
            const b = boxLabel(it.box);
            return (
              <li key={it.id} className="flex items-start gap-3 rounded-2xl border border-[#DCE8F8] bg-white px-3 py-3">
                <SpeakButton text={it.term} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="vocab-word text-[19px] text-[#10243F]">{it.term}</span>
                    {(it.ipa || it.pos) && <span className="text-[13px] text-[#4B6584]">{[it.ipa, it.pos].filter(Boolean).join(" · ")}</span>}
                  </div>
                  <p className="text-[14px] font-semibold text-[#10243F]">{it.meaning}</p>
                  {it.example && <p className="mt-0.5 text-[13px] italic text-[#4B6584]">{it.example}</p>}
                </div>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span className={`rounded-full px-2 py-0.5 text-[12px] font-bold ${b.cls}`}>{b.text}</span>
                  {it.due && (
                    <>
                      <BoxDots box={it.box} />
                      <span className={`text-[12px] ${it.due <= nowIso ? "font-extrabold text-[#9A5B00]" : "text-[#4B6584]"}`}>
                        Ôn {dueLabel(it.due)}
                      </span>
                    </>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
      {toast && <Toast text={toast} onDone={() => setToast("")} />}
    </div>
  );
}
