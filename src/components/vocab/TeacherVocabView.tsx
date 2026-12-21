"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Gamepad2, Pencil, Plus, Trash2 } from "lucide-react";
import type { VocabSetSummary } from "@/lib/vocab/server";
import { askConfirm } from "@/components/ConfirmDialog";
import { VocabLeaderboard } from "./VocabLeaderboard";
import { Avatar, ProgressBar, SkyHeader, Toast, api, formatXu } from "./ui";

type Overview = {
  class: { id: string; name: string };
  sets: Array<VocabSetSummary & { learners: number; masteryPct: number }>;
  students: Array<{
    id: string;
    name: string;
    avatarColor: string;
    hidden: boolean;
    xpWeek: number;
    xpAll: number;
    plays: number;
    lastDay: string | null;
    mastered: number;
    badges: number;
  }>;
  personalSets: VocabSetSummary[];
};

function shortDate(iso: string | null): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}${y === String(new Date().getFullYear()) ? "" : `/${y}`}`;
}

export function TeacherVocabView({ initialClass }: { initialClass: string | null }) {
  const router = useRouter();
  const [classes, setClasses] = useState<Array<{ id: string; name: string }>>([]);
  const [ov, setOv] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const load = useCallback(async (classId: string | null) => {
    try {
      setError("");
      const r = await api<{ classes: Array<{ id: string; name: string }>; overview: Overview | null }>(
        `/api/vocab/teacher${classId ? `?class=${encodeURIComponent(classId)}` : ""}`
      );
      setClasses(r.classes);
      setOv(r.overview);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không tải được.");
    }
  }, []);

  useEffect(() => {
    void load(initialClass);
  }, [load, initialClass]);

  const classId = ov?.class.id ?? null;
  const q = classId ? `?class=${encodeURIComponent(classId)}` : "";

  const pickClass = (id: string) => router.replace(`/teacher/tu-vung?class=${encodeURIComponent(id)}`);

  const removeSet = async (s: VocabSetSummary) => {
    const ok = await askConfirm({
      title: `Xóa bộ "${s.title}"?`,
      message: s.kind === "personal" ? `Đây là bộ từ riêng của ${s.ownerName}.` : "Học sinh mất tiến độ của bộ này. Xu đã nhận vẫn giữ.",
      confirmLabel: "Xóa bộ từ",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await api(`/api/vocab/sets/${s.id}`, { method: "DELETE" });
      setToast("Đã xóa bộ từ");
      await load(classId);
    } catch (e) {
      setToast(e instanceof Error ? e.message : "Không xóa được.");
    }
  };

  const toggleHidden = async (studentId: string, hidden: boolean) => {
    try {
      await api("/api/vocab/hidden", { method: "POST", body: JSON.stringify({ studentId, hidden }) });
      await load(classId);
    } catch (e) {
      setToast(e instanceof Error ? e.message : "Không lưu được.");
    }
  };

  if (error) return <p className="mx-auto max-w-xl rounded-2xl bg-white p-6 text-center font-bold text-[#9B1F45]">{error}</p>;

  const playedWeek = ov ? ov.students.filter((s) => s.xpWeek > 0).length : 0;
  const xpWeek = ov ? ov.students.reduce((a, s) => a + s.xpWeek, 0) : 0;

  return (
    <div className="mx-auto max-w-6xl">
      <SkyHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-[26px] font-extrabold leading-tight">Đua từ vựng</h1>
            <p className="text-[14px] text-white/90">Nạp từ sau mỗi buổi học — các em học bằng 7 trò và đua top theo lớp.</p>
          </div>
          <Link href={`/teacher/tu-vung/bo-tu/moi${q}`} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 text-[15px] font-extrabold text-[#1757BD] shadow-sm hover:bg-[#F3F8FF]">
            <Plus className="h-5 w-5" aria-hidden="true" /> Nạp bộ từ mới
          </Link>
        </div>
        {classes.length > 0 && (
          <div className="mt-4 flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Chọn lớp">
            {classes.map((c) => (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={c.id === classId}
                onClick={() => pickClass(c.id)}
                className={`min-h-10 shrink-0 rounded-full px-4 text-[13px] ${c.id === classId ? "bg-white font-extrabold text-[#1757BD]" : "bg-white/16 font-semibold text-white hover:bg-white/25"}`}
              >
                {c.name}
              </button>
            ))}
          </div>
        )}
      </SkyHeader>

      {!ov ? (
        classes.length === 0 && !error ? (
          <p className="mt-4 rounded-2xl bg-white p-6 text-center text-[#4B6584]">Chưa có lớp nào. Tạo lớp ở mục Lớp học trước nhé.</p>
        ) : (
          <div className="mt-4 h-48 animate-pulse rounded-3xl bg-white" aria-busy="true" />
        )
      ) : (
        <>
          <div className="mt-4 grid grid-cols-3 gap-2.5">
            <Kpi label="Bộ từ của lớp" value={String(ov.sets.length)} />
            <Kpi label="Em đã chơi tuần này" value={`${playedWeek}/${ov.students.length}`} />
            <Kpi label="Xu cả lớp tuần này" value={formatXu(xpWeek)} />
          </div>

          <section className="mt-6" aria-labelledby="tv-sets">
            <h2 id="tv-sets" className="mb-2.5 px-1 text-[13px] font-extrabold tracking-wider text-[#4B6584]">
              BỘ TỪ CỦA LỚP {ov.class.name.toUpperCase()}
            </h2>
            {ov.sets.length === 0 ? (
              <Link href={`/teacher/tu-vung/bo-tu/moi${q}`} className="block rounded-2xl border border-dashed border-[#9DBBE6] bg-white p-5 text-center">
                <span className="block font-extrabold text-[#10243F]">Lớp chưa có bộ từ nào</span>
                <span className="mt-1 block text-[13px] text-[#4B6584]">Bấm để nạp bộ từ của buổi học gần nhất.</span>
              </Link>
            ) : (
              <div className="grid gap-2.5 md:grid-cols-2">
                {ov.sets.map((s) => (
                  <div key={s.id} className="flex flex-col gap-2 rounded-2xl border border-[#DCE8F8] bg-white px-4 py-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="vocab-word truncate text-[20px] text-[#10243F]">{s.title}</p>
                        <p className="text-[12px] text-[#4B6584]">
                          {s.note ? `${s.note} · ` : ""}
                          {s.itemCount} từ · nạp {shortDate(s.createdAt)} · {s.learners}/{ov.students.length} em đã học
                        </p>
                      </div>
                      <span className="shrink-0 text-[13px] font-extrabold text-[#11663D]">{s.masteryPct}% thuộc</span>
                    </div>
                    <ProgressBar value={s.masteryPct} total={100} />
                    <div className="flex flex-wrap gap-1.5">
                      <Link href={`/teacher/tu-vung/bo-tu/${s.id}${q}`} className="btn-ghost-sm">
                        <Pencil className="h-4 w-4" aria-hidden="true" /> Sửa
                      </Link>
                      <Link href={`/teacher/tu-vung/choi?set=${s.id}&game=race${classId ? `&class=${encodeURIComponent(classId)}` : ""}`} className="btn-ghost-sm">
                        <Gamepad2 className="h-4 w-4" aria-hidden="true" /> Chơi thử
                      </Link>
                      <button type="button" onClick={() => removeSet(s)} className="btn-ghost-sm text-[#9B1F45]">
                        <Trash2 className="h-4 w-4" aria-hidden="true" /> Xóa
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <section className="min-w-0 rounded-[24px] border border-[#DCE8F8] bg-white p-3 sm:p-4" aria-labelledby="tv-students">
              <h2 id="tv-students" className="mb-2 px-1 text-[15px] font-extrabold text-[#10243F]">
                Tiến độ từng em
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-[13px]">
                  <thead className="text-[12px] text-[#4B6584]">
                    <tr>
                      <th className="px-2 py-1.5 font-extrabold">Học sinh</th>
                      <th className="px-2 py-1.5 text-right font-extrabold">Xu tuần</th>
                      <th className="px-2 py-1.5 text-right font-extrabold">Tổng xu</th>
                      <th className="px-2 py-1.5 text-right font-extrabold">Đã thuộc</th>
                      <th className="px-2 py-1.5 text-right font-extrabold">Huy hiệu</th>
                      <th className="px-2 py-1.5 text-right font-extrabold">Chơi gần nhất</th>
                      <th className="px-2 py-1.5 text-center font-extrabold">Ẩn khỏi bảng</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...ov.students]
                      .sort((a, b) => b.xpWeek - a.xpWeek || b.xpAll - a.xpAll)
                      .map((s) => (
                        <tr key={s.id} className={`border-t border-[#EEF3FA] ${s.hidden ? "opacity-55" : ""}`}>
                          <td className="px-2 py-2">
                            <span className="flex items-center gap-2">
                              <Avatar name={s.name} color={s.avatarColor} size={28} />
                              <span className="font-bold text-[#10243F]">{s.name}</span>
                            </span>
                          </td>
                          <td className="px-2 py-2 text-right font-extrabold text-[#1757BD]">{formatXu(s.xpWeek)}</td>
                          <td className="px-2 py-2 text-right">{formatXu(s.xpAll)}</td>
                          <td className="px-2 py-2 text-right">{s.mastered}</td>
                          <td className="px-2 py-2 text-right">{s.badges}</td>
                          <td className="px-2 py-2 text-right">{shortDate(s.lastDay)}</td>
                          <td className="px-2 py-2 text-center">
                            <input
                              type="checkbox"
                              checked={s.hidden}
                              onChange={(e) => toggleHidden(s.id, e.target.checked)}
                              aria-label={`Ẩn ${s.name} khỏi bảng xếp hạng`}
                              className="h-4 w-4 accent-[#226CE0]"
                            />
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 px-1 text-[12px] text-[#4B6584]">“Ẩn khỏi bảng” dùng cho tài khoản thử: em đó vẫn chơi được nhưng không lên bảng xếp hạng.</p>
            </section>

            <section className="min-w-0">
              <VocabLeaderboard classId={classId} teacher embedded classes={classes} onClassChange={pickClass} />
            </section>
          </div>

          <section className="mt-6" aria-labelledby="tv-personal">
            <h2 id="tv-personal" className="mb-2.5 px-1 text-[13px] font-extrabold tracking-wider text-[#4B6584]">
              BỘ TỪ CÁC EM TỰ TẠO · {ov.personalSets.length}
            </h2>
            {ov.personalSets.length === 0 ? (
              <p className="rounded-2xl bg-white px-4 py-3 text-[13px] text-[#4B6584]">Chưa em nào tự tạo bộ từ.</p>
            ) : (
              <ul className="grid gap-2 md:grid-cols-2">
                {ov.personalSets.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 rounded-2xl border border-[#DCE8F8] bg-white px-4 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-extrabold text-[#10243F]">{s.title}</p>
                      <p className="text-[12px] text-[#4B6584]">
                        {s.ownerName} · {s.itemCount} từ · {s.shared ? "đã chia sẻ cho lớp" : "riêng tư"}
                      </p>
                    </div>
                    <Link href={`/teacher/tu-vung/bo-tu/${s.id}${q}`} className="btn-ghost-sm">
                      Xem
                    </Link>
                    <button type="button" onClick={() => removeSet(s)} aria-label={`Xóa bộ ${s.title}`} className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#9B1F45] hover:bg-[#FDECEC]">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
      {toast && <Toast text={toast} onDone={() => setToast("")} />}
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-[#DCE8F8] bg-white px-3 py-3 text-center">
      <div className="text-[20px] font-extrabold text-[#10243F]">{value}</div>
      <div className="text-[12px] text-[#4B6584]">{label}</div>
    </div>
  );
}
