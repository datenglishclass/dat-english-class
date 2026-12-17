"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Headphones, BookOpen, FileText, Link2, RefreshCw, X, Plus, Unlink } from "lucide-react";
import { askConfirm } from "@/components/ConfirmDialog";

/* Reading/Listening for one class: the second curriculum, and giving homework two ways:
   handed in on Google Docs like Writing (always), or a test on IELTS DAT English once the
   class is linked to it (optional). */

type Lesson = { id: string; order_index: number; title: string; skill: string };
type Student = { id: string; name: string };
type IeltsStudent = { id: string; name: string; datUid: string | null; hasPin: boolean };
type LinkInfo = {
  configured: boolean;
  code: string;
  name: string;
  students: Student[];
  ielts: { code: string; name: string; students: IeltsStudent[] } | null;
  problem?: string;
};
type Test = {
  id: string;
  title: string;
  group: string;
  bank: boolean;
  skill: "reading" | "listening";
  passages: Array<{ n: number; title: string; count: number }>;
};
type Curriculum = { id: string; name: string; track?: string; lesson_count?: number };

const input = "pill-input w-full px-3 py-2 text-sm bg-white";
const label = "block text-xs font-bold text-[#355464] mb-1";

async function call(url: string, init?: RequestInit) {
  const res = await fetch(url, init).catch(() => null);
  const json = (await res?.json().catch(() => ({}))) ?? {};
  return { ok: Boolean(res?.ok), status: res?.status ?? 0, json };
}

export function RlTrackPanel({
  classId,
  rlCurriculumId,
  rlCurriculumName,
  rlLessons,
  onChanged,
  onAssign,
}: {
  classId: string;
  rlCurriculumId: string | null;
  rlCurriculumName: string | null;
  rlLessons: Lesson[];
  onChanged: () => Promise<void>;
  onAssign: () => void;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <RlCurriculumCard
        classId={classId}
        currentId={rlCurriculumId}
        currentName={rlCurriculumName}
        lessonCount={rlLessons.length}
        onChanged={onChanged}
      />
      <IeltsLinkCard classId={classId} onAssign={onAssign} onChanged={onChanged} />
    </div>
  );
}

function RlCurriculumCard({
  classId,
  currentId,
  currentName,
  lessonCount,
  onChanged,
}: {
  classId: string;
  currentId: string | null;
  currentName: string | null;
  lessonCount: number;
  onChanged: () => Promise<void>;
}) {
  const [list, setList] = useState<Curriculum[] | null>(null);
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [changing, setChanging] = useState(false);

  useEffect(() => {
    call("/api/curriculums").then(({ json }) => {
      const rl = ((json.curriculums as Curriculum[]) || []).filter((c) => c.track === "rl");
      setList(rl);
    });
  }, []);

  async function attach(force = false) {
    if (!pick) return;
    setBusy(true);
    setError("");
    const r = await call(`/api/classes/${classId}/rl-curriculum${force ? "?force=1" : ""}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ curriculumId: pick }),
    });
    setBusy(false);
    if (r.status === 409 && r.json.taught) {
      const ok = await askConfirm({
        title: "Đổi giáo trình Reading/Listening?",
        message: `${r.json.error} Bài đã giao vẫn giữ nguyên.`,
        confirmLabel: "Đổi và xóa tiến độ cũ",
        tone: "danger",
      });
      if (ok) await attach(true);
      return;
    }
    if (!r.ok) return setError(r.json.error || "Chưa gắn được.");
    setChanging(false);
    await onChanged();
  }

  async function detach() {
    const ok = await askConfirm({
      title: "Gỡ giáo trình Reading/Listening khỏi lớp?",
      message: "Danh sách buổi Reading/Listening của lớp sẽ bị xóa. Bài đã giao vẫn giữ nguyên.",
      confirmLabel: "Gỡ",
      tone: "danger",
    });
    if (!ok) return;
    let r = await call(`/api/classes/${classId}/rl-curriculum`, { method: "DELETE" });
    if (r.status === 409) {
      const sure = await askConfirm({
        title: "Xóa cả tiến độ đã dạy?",
        message: r.json.error,
        confirmLabel: "Gỡ và xóa tiến độ",
        tone: "danger",
      });
      if (!sure) return;
      r = await call(`/api/classes/${classId}/rl-curriculum?force=1`, { method: "DELETE" });
    }
    if (!r.ok) return setError(r.json.error || "Chưa gỡ được.");
    await onChanged();
  }

  const showPicker = !currentId || changing;
  return (
    <section className="card-soft p-5 space-y-3" aria-labelledby="rl-cur-h">
      <h3 id="rl-cur-h" className="flex items-center gap-2 text-base font-extrabold text-[#163242]">
        <BookOpen className="h-4 w-4 text-[#1d4ed8]" /> Giáo trình Reading/Listening
      </h3>
      {currentId && !changing && (
        <div className="space-y-2">
          <p className="text-sm text-[#355464]">
            <b className="text-[#163242]">{currentName}</b> · {lessonCount} buổi, chạy song song với giáo trình
            Writing/Speaking.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setChanging(true)} className="btn-ghost-sm">
              Đổi giáo trình
            </button>
            <button type="button" onClick={detach} className="btn-ghost-sm text-[#b42318]">
              Gỡ khỏi lớp
            </button>
          </div>
        </div>
      )}
      {showPicker && (
        <div className="space-y-2">
          {list === null ? (
            <p className="text-sm text-[#6b8796]">Đang tải…</p>
          ) : list.length === 0 ? (
            <p className="text-sm text-[#527182]">
              Chưa có giáo trình Reading/Listening nào.{" "}
              <Link href="/teacher/curriculums" className="font-bold text-[#0f766e] underline">
                Tạo ở trang Giáo trình
              </Link>{" "}
              (chọn loại &quot;Reading/Listening&quot;).
            </p>
          ) : (
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-0 flex-1">
                <label htmlFor="rl-cur" className={label}>
                  Chọn giáo trình
                </label>
                <select id="rl-cur" value={pick} onChange={(e) => setPick(e.target.value)} className={input}>
                  <option value="">—</option>
                  {list.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {typeof c.lesson_count === "number" ? ` (${c.lesson_count} buổi)` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <button type="button" disabled={!pick || busy} onClick={() => attach()} className="btn-primary-sm">
                {busy ? "Đang gắn…" : "Gắn vào lớp"}
              </button>
              {changing && (
                <button type="button" onClick={() => setChanging(false)} className="btn-ghost-sm">
                  Thôi
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm font-semibold text-[#b42318]">
          {error}
        </p>
      )}
    </section>
  );
}

function IeltsLinkCard({
  classId,
  onAssign,
  onChanged,
}: {
  classId: string;
  onAssign: () => void;
  onChanged: () => Promise<void>;
}) {
  const [info, setInfo] = useState<LinkInfo | null>(null);
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [showPairs, setShowPairs] = useState(false);
  const [showLinkForm, setShowLinkForm] = useState(false);

  const load = useCallback(async () => {
    const r = await call(`/api/classes/${classId}/ielts`);
    if (r.ok) setInfo(r.json as LinkInfo);
    else setError(r.json.error || "Không tải được.");
  }, [classId]);

  useEffect(() => {
    load();
  }, [load]);

  async function link(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const r = await call(`/api/classes/${classId}/ielts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "link", code: code.trim(), pin: pin.trim() }),
    });
    setBusy(false);
    setPin("");
    if (!r.ok) return setError(r.json.error || "Chưa nối được.");
    await load();
  }

  async function unlink() {
    const ok = await askConfirm({
      title: "Bỏ nối với IELTS DAT English?",
      message:
        "Bài Reading/Listening đã giao vẫn còn, nhưng học sinh không mở được và điểm không cập nhật cho tới khi nối lại.",
      confirmLabel: "Bỏ nối",
      tone: "danger",
    });
    if (!ok) return;
    await call(`/api/classes/${classId}/ielts`, { method: "DELETE" });
    await load();
  }

  async function sync() {
    setBusy(true);
    setNote("");
    const r = await call(`/api/classes/${classId}/ielts/sync?force=1`, { method: "POST" });
    setBusy(false);
    if (!r.ok) return setError(r.json.error || "Chưa lấy được điểm.");
    setNote(r.json.changed ? `Đã cập nhật ${r.json.changed} bài.` : "Không có điểm mới.");
    if (r.json.changed) await onChanged();
  }

  async function pair(studentId: string, ieltsStudentId: string) {
    setError("");
    const r = await call(`/api/classes/${classId}/ielts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        ieltsStudentId
          ? { action: "map", studentId, ieltsStudentId }
          : { action: "unmap", studentId }
      ),
    });
    if (!r.ok) setError(r.json.error || "Chưa ghép được.");
    await load();
  }

  const rows = useMemo(() => {
    if (!info?.ielts) return [];
    const ist = info.ielts.students;
    return info.students.map((s) => {
      const linked = ist.find((x) => x.datUid === s.id) || null;
      const same = linked ? null : ist.find((x) => !x.datUid && x.name.toLowerCase() === s.name.toLowerCase()) || null;
      return { s, linked, same };
    });
  }, [info]);

  return (
    <section className="card-soft p-5 space-y-3" aria-labelledby="rl-link-h">
      <h3 id="rl-link-h" className="flex items-center gap-2 text-base font-extrabold text-[#163242]">
        <Plus className="h-4 w-4 text-[#6d28d9]" /> Giao bài Reading/Listening
      </h3>
      <div className="flex flex-wrap gap-2">
        {info?.code && (
          <button type="button" onClick={onAssign} className="btn-primary-sm">
            <Link2 className="h-4 w-4" /> Giao đề trên IELTS DAT English
          </button>
        )}
        <Link
          href={`/teacher/classes/${classId}/assignments/new?skill=reading`}
          className={info?.code ? "btn-ghost-sm" : "btn-primary-sm"}
        >
          <FileText className="h-4 w-4" /> Giao bài nộp qua Google Docs
        </Link>
      </div>
      <p className="text-xs text-[#6b8796]">
        Nộp qua Google Docs giống bài Writing: mỗi em làm trên bản sao Docs rồi nộp, thầy cô chấm và ghi số câu đúng.
      </p>

      <div className="border-t border-[#e2f0f1] pt-3 space-y-3">
      {!info ? (
        <p className="text-sm text-[#6b8796]">Đang tải…</p>
      ) : !info.configured ? (
        <p className="text-sm text-[#527182]">
          Cầu nối với IELTS DAT English chưa được cài trên máy chủ của app lớp, nên chỉ giao được bài nộp qua
          Google Docs.
        </p>
      ) : !info.code && !showLinkForm ? (
        <div className="space-y-2">
          <p className="text-sm text-[#527182]">
            Không bắt buộc: nối lớp với IELTS DAT English để giao đề trên đó. Học sinh vào bài không cần PIN, máy tự
            chấm và điểm tự về đây.
          </p>
          <button type="button" onClick={() => setShowLinkForm(true)} className="btn-ghost-sm">
            <Link2 className="h-4 w-4" /> Nối với IELTS DAT English
          </button>
        </div>
      ) : !info.code ? (
        <form onSubmit={link} className="space-y-2">
          <p className="text-sm text-[#527182]">
            Nhập mã lớp và PIN giáo viên của lớp bên IELTS DAT English. Học sinh sẽ vào bài thẳng từ app này, không
            phải nhập PIN.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="ielts-code" className={label}>
                Mã lớp
              </label>
              <input
                id="ielts-code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                autoComplete="off"
                className={input}
                required
              />
            </div>
            <div>
              <label htmlFor="ielts-pin" className={label}>
                PIN giáo viên
              </label>
              <input
                id="ielts-pin"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                inputMode="numeric"
                type="password"
                autoComplete="off"
                className={input}
                required
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy} className="btn-primary-sm">
              {busy ? "Đang nối…" : "Nối lớp"}
            </button>
            <button type="button" onClick={() => setShowLinkForm(false)} className="btn-ghost-sm">
              Thôi
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-[#355464]">
            Đã nối với lớp <b className="text-[#163242]">{info.name || info.code}</b> ({info.code}).
          </p>
          {info.problem && (
            <p role="alert" className="text-sm font-semibold text-[#b42318]">
              {info.problem}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={sync} disabled={busy} className="btn-ghost-sm">
              <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} /> Cập nhật điểm
            </button>
            <button type="button" onClick={() => setShowPairs((v) => !v)} className="btn-ghost-sm" aria-expanded={showPairs}>
              Học sinh đã nối ({rows.filter((r) => r.linked).length}/{rows.length})
            </button>
            <button type="button" onClick={unlink} className="btn-ghost-sm text-[#b42318]">
              <Unlink className="h-4 w-4" /> Bỏ nối
            </button>
          </div>
          {note && (
            <p role="status" className="text-sm font-semibold text-[#0f766e]">
              {note}
            </p>
          )}
          {showPairs && info.ielts && (
            <div className="space-y-2">
              <p className="text-xs text-[#527182]">
                Em chưa nối sẽ tự nối khi bấm &quot;Làm bài&quot; lần đầu: trùng tên thì dùng tài khoản có sẵn (giữ lịch sử
                làm bài), không trùng thì tạo tài khoản mới. Tên khác nhau thì ghép tay ở đây.
              </p>
              <ul className="divide-y divide-[#eef7f7] rounded-xl border border-[#e2f0f1] bg-white">
                {rows.map(({ s, linked, same }) => (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                    <span className="text-sm font-semibold text-[#163242]">{s.name}</span>
                    <span className="flex items-center gap-2">
                      <label className="sr-only" htmlFor={`pair-${s.id}`}>
                        Tài khoản IELTS của {s.name}
                      </label>
                      <select
                        id={`pair-${s.id}`}
                        value={linked?.id || ""}
                        onChange={(e) => pair(s.id, e.target.value)}
                        className="pill-input px-2 py-1.5 text-xs bg-white max-w-[200px]"
                      >
                        <option value="">
                          {same ? `Tự nối: ${same.name}` : "Tự tạo khi mở bài"}
                        </option>
                        {info.ielts!.students
                          .filter((x) => !x.datUid || x.datUid === s.id)
                          .map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.name}
                            </option>
                          ))}
                      </select>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      </div>
      {error && (
        <p role="alert" className="text-sm font-semibold text-[#b42318]">
          {error}
        </p>
      )}
    </section>
  );
}

export function RlAssignModal({
  classId,
  lessons,
  students,
  presetLessonId,
  onClose,
  onDone,
}: {
  classId: string;
  lessons: Lesson[];
  students: Student[];
  presetLessonId?: string;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const presetSkill = lessons.find((l) => l.id === presetLessonId)?.skill;
  const [skill, setSkill] = useState<"reading" | "listening">(presetSkill === "listening" ? "listening" : "reading");
  const [tests, setTests] = useState<Test[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [q, setQ] = useState("");
  const [testId, setTestId] = useState("");
  const [mode, setMode] = useState("full");
  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState("");
  const [due, setDue] = useState("");
  const [lessonId, setLessonId] = useState(presetLessonId || "");
  const [studentId, setStudentId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    call(`/api/classes/${classId}/ielts/tests`).then((r) => {
      if (r.ok) setTests(r.json.tests as Test[]);
      else setLoadError(r.json.error || "Không lấy được danh sách đề.");
    });
  }, [classId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (tests || []).filter(
      (t) =>
        t.skill === skill &&
        (!needle || `${t.title} ${t.group}`.toLowerCase().includes(needle))
    );
  }, [tests, skill, q]);
  const test = tests?.find((t) => t.id === testId) || null;
  const unit = skill === "listening" ? "Part" : "Passage";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!test) return setError("Chọn một đề.");
    setBusy(true);
    setError("");
    const r = await call(`/api/classes/${classId}/assignments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        skill,
        ieltsTestId: test.id,
        ieltsMode: mode,
        title: title.trim(),
        prompt: prompt.trim(),
        dueDate: due || null,
        classLessonId: lessonId || null,
        studentId: studentId || null,
      }),
    });
    setBusy(false);
    if (!r.ok) return setError(r.json.error || "Chưa giao được.");
    await onDone();
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#163242]/45 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="rl-asg-h"
        className="card-soft w-full max-w-xl p-6 max-h-[92vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between mb-4">
          <h2 id="rl-asg-h" className="text-lg font-extrabold text-[#163242]">
            Giao bài Reading / Listening
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-full p-1.5 text-[#527182] hover:bg-[#eef9f9] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="-mt-2 mb-4 text-xs text-[#527182]">
          Đề trên IELTS DAT English, máy tự chấm.{" "}
          <Link
            href={`/teacher/classes/${classId}/assignments/new?skill=${skill}${lessonId ? `&lessonId=${lessonId}` : ""}`}
            className="font-bold text-[#0f766e] underline"
          >
            Giao bài nộp qua Google Docs
          </Link>
        </p>
        <form onSubmit={submit} className="space-y-4">
          <div role="radiogroup" aria-label="Kỹ năng" className="grid grid-cols-2 gap-2">
            {(["reading", "listening"] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={skill === k}
                onClick={() => {
                  setSkill(k);
                  setTestId("");
                  setMode("full");
                }}
                className={`flex min-h-11 items-center justify-center gap-2 rounded-full border text-sm font-extrabold transition ${
                  skill === k
                    ? k === "reading"
                      ? "border-[#1d4ed8] bg-[#e8f0ff] text-[#1d4ed8]"
                      : "border-[#6d28d9] bg-[#f2edff] text-[#6d28d9]"
                    : "border-[#cde6e8] bg-white text-[#527182]"
                }`}
              >
                {k === "reading" ? <BookOpen className="h-4 w-4" /> : <Headphones className="h-4 w-4" />}
                {k === "reading" ? "Reading" : "Listening"}
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="rl-q" className={label}>
              Đề trên IELTS DAT English
            </label>
            <input
              id="rl-q"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm theo tên đề hoặc bộ đề…"
              className={`${input} mb-2`}
            />
            {loadError ? (
              <p role="alert" className="text-sm font-semibold text-[#b42318]">
                {loadError}
              </p>
            ) : tests === null ? (
              <p className="text-sm text-[#6b8796]">Đang tải danh sách đề…</p>
            ) : shown.length === 0 ? (
              <p className="text-sm text-[#527182]">
                Không có đề {skill === "listening" ? "Listening" : "Reading"} nào
                {q ? " khớp" : ""}. Đề được thêm ở trang Thầy cô của IELTS DAT English.
              </p>
            ) : (
              <ul className="max-h-56 overflow-y-auto rounded-xl border border-[#e2f0f1] bg-white divide-y divide-[#eef7f7]">
                {shown.map((t) => (
                  <li key={t.id}>
                    <label className="flex cursor-pointer items-start gap-3 px-3 py-2.5 hover:bg-[#f6fbfb]">
                      <input
                        type="radio"
                        name="rl-test"
                        value={t.id}
                        checked={testId === t.id}
                        onChange={() => {
                          setTestId(t.id);
                          setMode("full");
                        }}
                        className="mt-1"
                      />
                      <span className="min-w-0">
                        <span className="block text-sm font-bold text-[#163242]">{t.title}</span>
                        <span className="block text-xs text-[#6b8796]">
                          {[t.group, `${t.passages.length} ${unit.toLowerCase()}`, t.bank ? "kho đề chung" : ""]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {test && (
            <div>
              <label htmlFor="rl-mode" className={label}>
                Phần cần làm
              </label>
              <select id="rl-mode" value={mode} onChange={(e) => setMode(e.target.value)} className={input}>
                <option value="full">
                  Full test ({test.passages.reduce((n, p) => n + p.count, 0)} câu)
                </option>
                {test.passages.map((p) => (
                  <option key={p.n} value={`p${p.n}`}>
                    {unit} {p.n}
                    {p.title && skill === "reading" ? ` · ${p.title}` : ""} ({p.count} câu)
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-[#6b8796]">
                Học sinh làm ở chế độ Thi thật. Chỉ tính bài nộp sau khi giao; làm nhiều lần thì lấy điểm cao nhất.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="rl-due" className={label}>
                Hạn nộp
              </label>
              <input id="rl-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} className={input} />
            </div>
            <div>
              <label htmlFor="rl-who" className={label}>
                Giao cho
              </label>
              <select id="rl-who" value={studentId} onChange={(e) => setStudentId(e.target.value)} className={input}>
                <option value="">Cả lớp ({students.length} em)</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {lessons.length > 0 && (
            <div>
              <label htmlFor="rl-lesson" className={label}>
                Gắn với buổi học (không bắt buộc)
              </label>
              <select id="rl-lesson" value={lessonId} onChange={(e) => setLessonId(e.target.value)} className={input}>
                <option value="">Không gắn</option>
                {lessons.map((l) => (
                  <option key={l.id} value={l.id}>
                    Buổi {l.order_index}: {l.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="rl-title" className={label}>
              Tên bài (để trống = theo tên đề)
            </label>
            <input id="rl-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} className={input} />
          </div>
          <div>
            <label htmlFor="rl-note" className={label}>
              Lời dặn (không bắt buộc)
            </label>
            <textarea
              id="rl-note"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={2}
              maxLength={4000}
              className="pill-input w-full rounded-2xl px-3 py-2 text-sm bg-white"
            />
          </div>

          {error && (
            <p role="alert" className="text-sm font-semibold text-[#b42318]">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="btn-ghost-sm">
              Hủy
            </button>
            <button type="submit" disabled={busy || !test} className="btn-primary-sm">
              {busy ? "Đang giao…" : "Giao bài"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/** Student page for a Reading/Listening homework: open it on IELTS DAT English, see the score. */
export function StudentIeltsTask({
  saId,
  status,
  linked,
  score,
  scoreTotal,
  scoreBand,
  scoredAt,
  skill,
  onRefresh,
}: {
  saId: string;
  status: string;
  linked: boolean;
  score: number | null;
  scoreTotal: number | null;
  scoreBand: string | null;
  scoredAt: string | null;
  skill: string;
  onRefresh: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const done = status === "completed" && typeof score === "number";

  async function open() {
    setBusy(true);
    setError("");
    const r = await call(`/api/student-assignments/${saId}/ielts-open`, { method: "POST" });
    if (!r.ok || typeof r.json.url !== "string") {
      setBusy(false);
      return setError(r.json.error || "Chưa mở được bài. Thử lại sau ít phút.");
    }
    window.location.href = r.json.url;
  }

  async function refresh() {
    setChecking(true);
    await onRefresh();
    setChecking(false);
  }

  const Icon = skill === "listening" ? Headphones : BookOpen;
  return (
    <section className="card-soft p-5 sm:p-6 space-y-4" aria-labelledby="ielts-task-h">
      <div className="flex items-start gap-3">
        <span
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white ${
            skill === "listening" ? "bg-[#6d28d9]" : "bg-[#1d4ed8]"
          }`}
        >
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 id="ielts-task-h" className="text-base font-extrabold text-[#163242]">
            {done ? "Em đã làm bài này" : "Làm bài trên IELTS DAT English"}
          </h2>
          {done ? (
            <p className="mt-1 text-2xl font-extrabold text-[#0f766e]">
              {score}/{scoreTotal} câu đúng{scoreBand ? ` · Band ${scoreBand}` : ""}
            </p>
          ) : (
            <p className="mt-1 text-sm text-[#355464]">
              Bấm nút bên dưới, bài mở ngay ở chế độ Thi thật, không cần nhập PIN. Làm xong bấm{" "}
              <b>Về lớp DAT</b>, điểm tự hiện ở đây.
            </p>
          )}
          {done && scoredAt && (
            <p className="text-xs text-[#6b8796]">
              Nộp lúc {new Date(scoredAt).toLocaleString("vi-VN")}. Làm lại thì tính lần cao điểm nhất.
            </p>
          )}
        </div>
      </div>
      {!linked ? (
        <p role="alert" className="text-sm font-semibold text-[#b42318]">
          Lớp chưa nối với IELTS DAT English nên chưa mở được bài. Em báo thầy cô nhé.
        </p>
      ) : (
        <div className="flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            onClick={open}
            disabled={busy}
            className={`${done ? "btn-ghost-sm" : "btn-tangerine rounded-full px-5 text-sm font-extrabold"} min-h-11 inline-flex items-center justify-center gap-2`}
          >
            {busy ? "Đang mở…" : done ? "Làm lại" : "Làm bài"}
          </button>
          <button type="button" onClick={refresh} disabled={checking} className="btn-ghost-sm min-h-11">
            <RefreshCw className={`h-4 w-4 ${checking ? "animate-spin" : ""}`} />
            {checking ? "Đang kiểm tra…" : "Cập nhật điểm"}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm font-semibold text-[#b42318]">
          {error}
        </p>
      )}
    </section>
  );
}
