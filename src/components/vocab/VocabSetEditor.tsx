"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus, Trash2, Wand2 } from "lucide-react";
import type { VocabItem } from "@/lib/vocab/server";
import { LIMITS, parseVocabText } from "@/lib/vocab/shared";
import { askConfirm } from "@/components/ConfirmDialog";
import { SkyHeader, Toast, api } from "./ui";

type Row = { key: string; id?: string; term: string; meaning: string; ipa: string; pos: string; example: string };

let rowSeq = 0;
const newKey = () => `r${++rowSeq}`;
const emptyRow = (): Row => ({ key: newKey(), term: "", meaning: "", ipa: "", pos: "", example: "" });

const SAMPLE = `pollution (n) /pəˈluːʃn/ - sự ô nhiễm
sustainable	bền vững	adj	Solar power is a sustainable source of energy.
renewable energy | năng lượng tái tạo`;

export function VocabSetEditor({
  role,
  setId,
  classId,
}: {
  role: "teacher" | "student";
  setId?: string;
  classId: string | null;
}) {
  const router = useRouter();
  const isTeacher = role === "teacher";
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [rows, setRows] = useState<Row[]>([emptyRow()]);
  const [paste, setPaste] = useState("");
  const [classes, setClasses] = useState<Array<{ id: string; name: string }>>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set(classId ? [classId] : []));
  const [notify, setNotify] = useState(true);
  const [shared, setShared] = useState(false);
  const [hasClass, setHasClass] = useState(false);
  const [loading, setLoading] = useState(Boolean(setId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [tried, setTried] = useState(false);

  const q = classId ? `?class=${encodeURIComponent(classId)}` : "";
  const base = isTeacher ? "/teacher/tu-vung" : "/student/tu-vung";
  const backHref = setId && !isTeacher ? `${base}/bo-tu/${setId}${q}` : `${base}${q}`;

  useEffect(() => {
    if (isTeacher && !setId) {
      api<{ classes: Array<{ id: string; name: string }> }>("/api/vocab/teacher?only=classes")
        .then((r) => {
          setClasses(r.classes);
          if (!classId && r.classes[0]) setPicked(new Set([r.classes[0].id]));
        })
        .catch(() => {});
    }
    if (!isTeacher && !setId) {
      api<{ classes: Array<{ id: string }> }>(`/api/vocab/home${q}`)
        .then((r) => setHasClass(r.classes.length > 0))
        .catch(() => {});
    }
  }, [isTeacher, setId, classId, q]);

  useEffect(() => {
    if (!setId) return;
    api<{ set: { title: string; note: string; shared: boolean; classId: string | null; canEdit: boolean }; items: VocabItem[] }>(
      `/api/vocab/sets/${encodeURIComponent(setId)}`
    )
      .then((r) => {
        if (!r.set.canEdit) {
          setError("Em không sửa được bộ từ này.");
          return;
        }
        setTitle(r.set.title);
        setNote(r.set.note);
        setShared(r.set.shared);
        setHasClass(Boolean(r.set.classId));
        setRows(r.items.map((i) => ({ key: newKey(), id: i.id, term: i.term, meaning: i.meaning, ipa: i.ipa, pos: i.pos, example: i.example })));
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Không tải được."))
      .finally(() => setLoading(false));
  }, [setId]);

  const filled = useMemo(() => rows.filter((r) => r.term.trim() || r.meaning.trim()), [rows]);
  const missing = filled.filter((r) => !r.term.trim() || !r.meaning.trim()).length;
  const ready = filled.length - missing;

  const addParsed = () => {
    const items = parseVocabText(paste);
    if (items.length === 0) {
      setToast("Chưa đọc được dòng nào. Xem lại cách viết ở gợi ý nhé.");
      return;
    }
    const keep = rows.filter((r) => r.term.trim() || r.meaning.trim());
    const next = [...keep, ...items.map((i) => ({ key: newKey(), ...i }))].slice(0, LIMITS.items);
    setRows(next);
    setPaste("");
    setToast(`Đã thêm ${items.length} từ vào bảng`);
  };

  const update = (key: string, field: keyof Row, value: string) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, [field]: value } : r)));

  const save = async () => {
    setTried(true);
    setError("");
    if (!title.trim()) return setError("Đặt tên cho bộ từ trước nhé.");
    if (ready === 0) return setError("Bộ từ cần ít nhất 1 từ có cả nghĩa.");
    if (missing > 0) {
      const ok = await askConfirm({
        title: `${missing} dòng còn thiếu từ hoặc nghĩa`,
        message: "Những dòng này sẽ bị bỏ qua khi lưu.",
        confirmLabel: "Vẫn lưu",
      });
      if (!ok) return;
    }
    if (isTeacher && !setId && picked.size === 0) return setError("Chọn ít nhất một lớp.");
    setSaving(true);
    try {
      const items = filled.map((r) => ({ id: r.id, term: r.term, meaning: r.meaning, ipa: r.ipa, pos: r.pos, example: r.example }));
      if (setId) {
        await api(`/api/vocab/sets/${setId}`, { method: "PATCH", body: JSON.stringify({ title, note, items }) });
        router.push(isTeacher ? `${base}${q}` : `${base}/bo-tu/${setId}${q}`);
      } else {
        const r = await api<{ ids: string[] }>("/api/vocab/sets", {
          method: "POST",
          body: JSON.stringify({ title, note, items, classIds: [...picked], classId, shared, notify }),
        });
        if (isTeacher) {
          const first = [...picked][0];
          router.push(`${base}${first ? `?class=${encodeURIComponent(first)}` : ""}`);
        } else router.push(`${base}/bo-tu/${r.ids[0]}${q}`);
      }
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không lưu được.");
      setSaving(false);
    }
  };

  const removeSet = async () => {
    if (!setId) return;
    const ok = await askConfirm({
      title: `Xóa bộ "${title}"?`,
      message: "Bộ từ và tiến độ học của học sinh với bộ này sẽ mất. Xu đã nhận vẫn giữ.",
      confirmLabel: "Xóa bộ từ",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await api(`/api/vocab/sets/${setId}`, { method: "DELETE" });
      router.push(`${base}${q}`);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không xóa được.");
    }
  };

  const heading = setId ? "Sửa bộ từ" : isTeacher ? "Nạp bộ từ sau buổi học" : "Tạo bộ từ của em";

  if (loading) return <div className="vocab-sky mx-auto h-32 max-w-4xl animate-pulse rounded-[28px]" aria-busy="true" />;

  return (
    <div className="mx-auto max-w-4xl pb-28">
      <SkyHeader>
        <div className="flex items-center gap-2">
          <Link href={backHref} aria-label="Quay lại" className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/20 hover:bg-white/30">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="text-[22px] font-extrabold">{heading}</h1>
        </div>
        <p className="mt-1 text-[14px] text-white/90">
          {isTeacher
            ? "Dán danh sách từ của buổi học, kiểm tra lại bảng rồi lưu. Học sinh của lớp được chọn sẽ thấy ngay."
            : "Gom những từ em muốn nhớ. Bộ từ của em chơi được đủ 7 trò và vẫn tính xu."}
        </p>
      </SkyHeader>

      <div className="mt-4 grid gap-4">
        <div className="grid gap-3 rounded-[24px] border border-[#DCE8F8] bg-white p-4 sm:grid-cols-2 sm:p-5">
          <label className="flex flex-col gap-1">
            <span className="text-[13px] font-extrabold text-[#10243F]">Tên bộ từ</span>
            <input
              value={title}
              maxLength={LIMITS.title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isTeacher ? "Ví dụ: Environment" : "Ví dụ: Từ hay trong phim"}
              className={`min-h-11 rounded-xl border px-3 text-[15px] outline-none focus:border-[#226CE0] ${tried && !title.trim() ? "border-[#E5484D]" : "border-[#DCE8F8]"}`}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[13px] font-extrabold text-[#10243F]">Ghi chú (không bắt buộc)</span>
            <input
              value={note}
              maxLength={LIMITS.note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={isTeacher ? "Ví dụ: Buổi 17 · Unit 5" : "Ví dụ: bài đọc tuần 3"}
              className="min-h-11 rounded-xl border border-[#DCE8F8] px-3 text-[15px] outline-none focus:border-[#226CE0]"
            />
          </label>

          {isTeacher && !setId && (
            <fieldset className="sm:col-span-2">
              <legend className="text-[13px] font-extrabold text-[#10243F]">Giao cho lớp</legend>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {classes.map((c) => {
                  const on = picked.has(c.id);
                  return (
                    <label key={c.id} className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-3 text-[14px] font-bold ${on ? "border-[#226CE0] bg-[#E8F1FF] text-[#10243F]" : "border-[#DCE8F8] text-[#4B6584]"}`}>
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => {
                          const n = new Set(picked);
                          if (on) n.delete(c.id);
                          else n.add(c.id);
                          setPicked(n);
                        }}
                        className="h-4 w-4 accent-[#226CE0]"
                      />
                      {c.name}
                    </label>
                  );
                })}
                {classes.length === 0 && <span className="text-[13px] text-[#4B6584]">Chưa có lớp nào.</span>}
              </div>
              <label className="mt-3 flex cursor-pointer items-center gap-2 text-[14px] text-[#10243F]">
                <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="h-4 w-4 accent-[#226CE0]" />
                Báo cho học sinh qua thông báo trên điện thoại
              </label>
            </fieldset>
          )}

          {!isTeacher && !setId && hasClass && (
            <label className="flex cursor-pointer items-center gap-2 text-[14px] text-[#10243F] sm:col-span-2">
              <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} className="h-5 w-5 accent-[#2EB872]" />
              Chia sẻ cho lớp (bạn cùng lớp chơi được bộ này)
            </label>
          )}
        </div>

        <div className="rounded-[24px] border border-[#DCE8F8] bg-white p-4 sm:p-5">
          <label htmlFor="vocab-paste" className="text-[15px] font-extrabold text-[#10243F]">
            Dán nhanh danh sách từ
          </label>
          <p className="mt-1 text-[13px] text-[#4B6584]">
            Chép thẳng từ Excel / Google Sheets (các cột: từ, nghĩa, phiên âm, từ loại, câu ví dụ), hoặc mỗi dòng một từ kiểu{" "}
            <code className="rounded bg-[#F3F8FF] px-1">pollution (n) - sự ô nhiễm</code>. Câu ví dụ có chứa từ thì mở được trò Điền vào câu.
          </p>
          <textarea
            id="vocab-paste"
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
            rows={5}
            placeholder={SAMPLE}
            className="mt-2 w-full rounded-xl border border-[#DCE8F8] px-3 py-2 font-mono text-[14px] outline-none focus:border-[#226CE0]"
          />
          <button type="button" onClick={addParsed} disabled={!paste.trim()} className="btn-mint mt-2 inline-flex items-center gap-2 rounded-full px-4 text-[14px] font-extrabold">
            <Wand2 className="h-4 w-4" aria-hidden="true" /> Đọc và thêm vào bảng
          </button>
        </div>

        <div className="rounded-[24px] border border-[#DCE8F8] bg-white p-3 sm:p-5">
          <div className="mb-2 flex items-center justify-between px-1">
            <h2 className="text-[15px] font-extrabold text-[#10243F]">
              Bảng từ · {ready} từ{missing ? ` · ${missing} dòng thiếu` : ""}
            </h2>
            <span className="text-[12px] text-[#4B6584]">tối đa {LIMITS.items}</span>
          </div>
          <div className="hidden grid-cols-[1.1fr_1.5fr_0.9fr_0.55fr_40px] gap-2 px-1 pb-1 text-[12px] font-extrabold text-[#4B6584] md:grid">
            <span>Từ / cụm từ</span>
            <span>Nghĩa tiếng Việt</span>
            <span>Phiên âm</span>
            <span>Từ loại</span>
            <span />
          </div>
          <ol className="flex flex-col gap-2">
            {rows.map((r, i) => {
              const bad = tried && (r.term.trim() || r.meaning.trim()) && (!r.term.trim() || !r.meaning.trim());
              return (
                <li key={r.key} className={`rounded-2xl border p-2 ${bad ? "border-[#E5484D] bg-[#FFF6F6]" : "border-[#EEF3FA] bg-[#FAFCFF]"}`}>
                  <div className="grid grid-cols-2 gap-2 md:grid-cols-[1.1fr_1.5fr_0.9fr_0.55fr_40px]">
                    <input aria-label={`Từ ${i + 1}`} value={r.term} maxLength={LIMITS.term} onChange={(e) => update(r.key, "term", e.target.value)} placeholder="word" className="min-h-10 rounded-lg border border-[#DCE8F8] bg-white px-2.5 text-[15px] font-bold outline-none focus:border-[#226CE0]" />
                    <input aria-label={`Nghĩa ${i + 1}`} value={r.meaning} maxLength={LIMITS.meaning} onChange={(e) => update(r.key, "meaning", e.target.value)} placeholder="nghĩa" className="min-h-10 rounded-lg border border-[#DCE8F8] bg-white px-2.5 text-[15px] outline-none focus:border-[#226CE0]" />
                    <input aria-label={`Phiên âm ${i + 1}`} value={r.ipa} maxLength={LIMITS.ipa} onChange={(e) => update(r.key, "ipa", e.target.value)} placeholder="/phiên âm/" className="min-h-10 rounded-lg border border-[#DCE8F8] bg-white px-2.5 text-[14px] outline-none focus:border-[#226CE0]" />
                    <div className="flex gap-2 md:contents">
                      <input aria-label={`Từ loại ${i + 1}`} value={r.pos} maxLength={LIMITS.pos} onChange={(e) => update(r.key, "pos", e.target.value)} placeholder="n / v / adj" className="min-h-10 w-full min-w-0 rounded-lg border border-[#DCE8F8] bg-white px-2.5 text-[14px] outline-none focus:border-[#226CE0]" />
                      <button
                        type="button"
                        aria-label={`Xóa dòng ${i + 1}`}
                        onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((x) => x.key !== r.key) : [emptyRow()]))}
                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#9B1F45] hover:bg-[#FDECEC]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <input aria-label={`Câu ví dụ ${i + 1}`} value={r.example} maxLength={LIMITS.example} onChange={(e) => update(r.key, "example", e.target.value)} placeholder="Câu ví dụ tiếng Anh (không bắt buộc)" className="mt-2 min-h-10 w-full rounded-lg border border-[#DCE8F8] bg-white px-2.5 text-[14px] italic outline-none focus:border-[#226CE0]" />
                </li>
              );
            })}
          </ol>
          <button
            type="button"
            disabled={rows.length >= LIMITS.items}
            onClick={() => setRows((rs) => [...rs, emptyRow()])}
            className="mt-2 inline-flex min-h-10 items-center gap-1 rounded-full px-3 text-[14px] font-extrabold text-[#1757BD] hover:bg-[#E8F1FF]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" /> Thêm từ
          </button>
        </div>

        {isTeacher && setId && (
          <div className="flex items-center justify-between gap-3 rounded-[24px] border border-[#F5C2C7] bg-white p-4">
            <span className="text-[13px] text-[#4B6584]">Xóa bộ từ khỏi lớp (học sinh mất tiến độ của bộ này).</span>
            <button type="button" onClick={removeSet} className="btn-ghost-sm text-[#9B1F45]">
              <Trash2 className="h-4 w-4" aria-hidden="true" /> Xóa bộ từ
            </button>
          </div>
        )}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#DCE8F8] bg-white/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center gap-3">
          <p className="min-w-0 flex-1 text-[13px] text-[#4B6584]">{error ? <span className="font-bold text-[#9B1F45]">{error}</span> : `${ready} từ sẵn sàng`}</p>
          <button type="button" onClick={save} disabled={saving} className="btn-tangerine rounded-full px-6 text-[15px] font-extrabold">
            {saving ? "Đang lưu…" : setId ? "Lưu thay đổi" : isTeacher ? "Nạp cho lớp" : "Tạo bộ từ"}
          </button>
        </div>
      </div>
      {toast && <Toast text={toast} onDone={() => setToast("")} />}
    </div>
  );
}
