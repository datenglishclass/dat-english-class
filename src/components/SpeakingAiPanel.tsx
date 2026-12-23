"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowRight, Ear, Loader2, RotateCw } from "lucide-react";
import type { FeedbackAnchor } from "@/lib/types";
import type { SpeakingDraft, SpeakingMode } from "@/lib/speaking-ai-core";
import type { SpeakingDraftState } from "@/lib/speaking-ai";

export type SpeakingDraftForForm = {
  strengths: string;
  areas: string;
  next: string;
  anchors: FeedbackAnchor[];
  scores: Record<string, string> | null;
};

type Info = {
  ready: boolean;
  suggestedMode: SpeakingMode;
  reference: string;
  draft: SpeakingDraftState | null;
};

const MODES: Array<{ key: SpeakingMode; label: string }> = [
  { key: "drill", label: "Đọc âm, đọc từ" },
  { key: "answer", label: "Trả lời câu hỏi" },
];

const BAND_LABEL: Record<string, string> = {
  FC: "Trôi chảy",
  LR: "Từ vựng",
  GRA: "Ngữ pháp",
  P: "Phát âm",
};

/**
 * Gemini listens to the recording and drafts a marking for the teacher. Nothing is saved
 * as feedback here: "Đưa vào khung nhận xét" only fills the form on the right.
 */
export function SpeakingAiPanel({
  studentAssignmentId,
  versionId,
  hasAudio,
  studentName,
  onSeek,
  onUse,
}: {
  studentAssignmentId: string;
  versionId: string;
  hasAudio: boolean;
  studentName: string;
  onSeek: (ts: string) => void;
  onUse: (draft: SpeakingDraftForForm) => Promise<boolean>;
}) {
  const url = `/api/student-assignments/${studentAssignmentId}/ai-speaking`;
  const [info, setInfo] = useState<Info | null>(null);
  const [mode, setMode] = useState<SpeakingMode>("answer");
  const [reference, setReference] = useState("");
  const [setupOpen, setSetupOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState("");
  const [openFailed, setOpenFailed] = useState(false);
  const [withScores, setWithScores] = useState(false);
  const [used, setUsed] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const alive = useRef(true);

  const load = useCallback(
    async (first: boolean) => {
      try {
        const res = await fetch(`${url}?version=${encodeURIComponent(versionId)}`, {
          cache: "no-store",
        });
        if (!alive.current) return;
        if (!res.ok) {
          if (first) setOpenFailed(true);
          return;
        }
        const json = (await res.json()) as Info;
        if (!alive.current) return;
        setInfo(json);
        setOpenFailed(false);
        if (first) {
          setMode(json.draft?.mode ?? json.suggestedMode);
          setReference(json.reference);
        }
      } catch {
        // While a run is going the next poll tries again
        if (first && alive.current) setOpenFailed(true);
      }
    },
    [url, versionId]
  );

  useEffect(() => {
    alive.current = true;
    setInfo(null);
    setProblem("");
    setUsed(false);
    setSetupOpen(false);
    if (hasAudio) load(true);
    return () => {
      alive.current = false;
    };
  }, [load, hasAudio]);

  const running = info?.draft?.status === "running";
  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const clock = setInterval(() => setNow(Date.now()), 1000);
    const poll = setInterval(() => load(false), 3000);
    return () => {
      clearInterval(clock);
      clearInterval(poll);
    };
  }, [running, load]);

  async function start() {
    setStarting(true);
    setProblem("");
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ versionId, mode, reference }),
      });
      const json = await res.json();
      if (!res.ok) {
        setProblem(json.error || "Chưa bắt đầu được. Bấm thử lại.");
      } else {
        setInfo((prev) => (prev ? { ...prev, draft: json.draft } : prev));
        setSetupOpen(false);
        setUsed(false);
      }
    } catch {
      setProblem("Mất kết nối mạng. Bấm thử lại.");
    }
    setStarting(false);
  }

  if (!hasAudio) {
    return (
      <div className="card-soft flex items-start gap-2.5 p-4 text-xs leading-relaxed text-[#527182]">
        <Ear className="mt-0.5 h-4 w-4 shrink-0 text-[#5c7b8c]" />
        <p>
          Bài này không có file ghi âm trong app nên máy không nghe được. Nếu cần, nhờ học sinh
          nộp lại và chọn file ghi âm (m4a, mp3).
        </p>
      </div>
    );
  }
  if (!info) {
    return (
      <div className="card-soft p-4 text-xs leading-relaxed text-[#527182]" role="status">
        {openFailed ? (
          <>
            Chưa mở được mục máy nghe nháp.{" "}
            <button
              type="button"
              onClick={() => {
                setOpenFailed(false);
                load(true);
              }}
              className="font-bold text-[#0f766e] hover:underline cursor-pointer"
            >
              Thử lại
            </button>
          </>
        ) : (
          "Đang mở mục máy nghe nháp..."
        )}
      </div>
    );
  }
  if (!info.ready) {
    return (
      <div className="card-soft p-4 text-xs leading-relaxed text-[#527182]">
        Máy nghe Speaking chưa bật: trang web chưa có khóa Gemini.
      </div>
    );
  }

  const draft = info.draft;
  const result = draft?.result ?? null;
  const showSetup = !running && (setupOpen || !result);
  const waited = draft ? Math.max(0, Math.round((now - Date.parse(draft.startedAt)) / 1000)) : 0;
  const callName = studentName.trim().split(/\s+/).slice(-1)[0] || studentName;

  async function putInForm(d: SpeakingDraft) {
    const named = (s: string) => s.replaceAll("[TÊN]", callName);
    const ok = await onUse({
      strengths: named(d.student.strengths),
      areas: named(d.student.areas),
      next: named(d.student.next),
      anchors: d.anchors.map((a) => ({ ...a, note: named(a.note) })),
      scores:
        withScores && d.bands.length > 0
          ? Object.fromEntries(d.bands.map((b) => [b.key, String(b.band)]))
          : null,
    });
    if (ok) setUsed(true);
  }

  return (
    <section className="card-soft space-y-4 p-5" aria-label="Máy nghe nháp">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#163242]">
          <Ear className="h-4 w-4 text-[#2ec4b6]" />
          Máy nghe nháp
        </h2>
        <span className="text-[12px] font-semibold text-[#6b8796]">Học sinh không thấy mục này</span>
      </div>

      {running && (
        <p
          role="status"
          className="flex items-start gap-2.5 rounded-2xl border border-[#d8eeee] bg-[#f7fcfc] px-4 py-3 text-xs leading-relaxed text-[#355464]"
        >
          <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-[#2ec4b6]" />
          <span>
            <strong className="text-[#163242]">Đang nghe, {waited} giây.</strong> Thường mất khoảng
            nửa phút, lâu hơn khi Google đông. Bạn có thể sang bài khác rồi quay lại.
          </span>
        </p>
      )}

      {!running && draft?.status === "failed" && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold leading-relaxed text-amber-900"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          {draft.error}
        </p>
      )}

      {showSetup && (
        <div className="space-y-3">
          <div role="group" aria-label="Loại bài" className="flex flex-wrap gap-2">
            {MODES.map((m) => (
              <button
                key={m.key}
                type="button"
                aria-pressed={mode === m.key}
                onClick={() => setMode(m.key)}
                className={`min-h-10 rounded-full border px-4 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                  mode === m.key
                    ? "border-[#163242] bg-[#163242] text-white"
                    : "border-[#cde6e8] bg-white text-[#355464] hover:border-[#2ec4b6]"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <p className="text-xs leading-relaxed text-[#527182]">
            {mode === "drill"
              ? "Chỉ xét phát âm từng từ, không cho band."
              : "Xét đủ 4 tiêu chí. Band chỉ là ước lượng từ một bài ngắn."}
          </p>
          <div>
            <label
              htmlFor={`ai-ref-${versionId}`}
              className="mb-1 block text-xs font-bold text-[#355464]"
            >
              {mode === "drill"
                ? "Các từ, câu học sinh phải đọc (nên dán vào, máy sẽ nghe chuẩn hơn)"
                : "Câu hỏi học sinh trả lời (không bắt buộc)"}
            </label>
            <textarea
              id={`ai-ref-${versionId}`}
              rows={3}
              maxLength={4000}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder={
                mode === "drill" ? "pen, pig, baby, happy..." : "What do you usually do in the morning?"
              }
              className="pill-input w-full px-3.5 py-2 text-sm leading-relaxed"
            />
            <p className="mt-1 text-[12px] text-[#6b8796]">
              Dán một lần, các em khác cùng bài sẽ có sẵn.
            </p>
          </div>
          {problem && (
            <p role="alert" className="text-xs font-bold text-red-700">
              {problem}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={start}
              disabled={starting}
              className="btn-mint inline-flex min-h-11 items-center gap-1.5 rounded-full px-5 py-2 text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              <Ear className="h-4 w-4" />
              {starting ? "Đang gửi..." : result || draft ? "Nghe lại từ đầu" : "Cho máy nghe bài này"}
            </button>
            {result && (
              <button
                type="button"
                onClick={() => setSetupOpen(false)}
                className="text-xs font-bold text-[#527182] hover:underline cursor-pointer"
              >
                Hủy
              </button>
            )}
          </div>
          <p className="text-[12px] leading-relaxed text-[#6b8796]">
            File ghi âm và đề bài được gửi tới Google Gemini, không kèm tên học sinh.
          </p>
        </div>
      )}

      {result && (
        <DraftView
          result={result}
          onSeek={onSeek}
          footer={
            <div className="space-y-3 border-t border-[#e5f3f3] pt-4">
              {result.bands.length > 0 && (
                <label className="flex items-center gap-2.5 text-xs font-bold text-[#163242] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={withScores}
                    onChange={(e) => setWithScores(e.target.checked)}
                    className="h-4 w-4 accent-[#ff9f38]"
                  />
                  Đưa cả 4 band vào (học sinh sẽ thấy khi bạn gửi)
                </label>
              )}
              <div className="flex flex-wrap items-center gap-3">
                {result.audioOk && (
                  <button
                    type="button"
                    onClick={() => putInForm(result)}
                    className="btn-tangerine inline-flex min-h-11 items-center gap-1.5 rounded-full px-5 py-2 text-xs font-extrabold cursor-pointer"
                  >
                    Đưa vào khung nhận xét <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
                {!running && !showSetup && (
                  <button
                    type="button"
                    onClick={() => setSetupOpen(true)}
                    className="inline-flex min-h-11 items-center gap-1.5 text-xs font-bold text-[#0f766e] hover:underline cursor-pointer"
                  >
                    <RotateCw className="h-3.5 w-3.5" /> Nghe lại
                  </button>
                )}
              </div>
              <p role="status" className="text-[12px] leading-relaxed text-[#6b8796]">
                {used
                  ? "Đã điền vào khung nhận xét. Bạn đọc lại, sửa rồi mới gửi."
                  : "Máy có thể nghe nhầm. Chỉ những lỗi chắc chắn mới được đưa vào khung nhận xét."}
                {result.backup &&
                  " Model chính của Google đang bận nên model dự phòng đã nghe bài này, có thể sót lỗi phát âm nhiều hơn."}
              </p>
            </div>
          }
        />
      )}
    </section>
  );
}

function Mark({ at, onSeek }: { at: string; onSeek: (ts: string) => void }) {
  if (!at) return null;
  return (
    <button
      type="button"
      onClick={() => onSeek(at)}
      aria-label={`Nghe từ ${at}`}
      className="shrink-0 rounded-full border border-[#ffd8ad] bg-[#fff7ec] px-2.5 py-1 text-[12px] font-extrabold tabular-nums text-[#c25e00] hover:border-[#ff9f38] cursor-pointer"
    >
      {at}
    </button>
  );
}

function Unsure() {
  return (
    <span className="ml-1.5 whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-[12px] font-bold text-amber-900">
      cần nghe lại
    </span>
  );
}

function Title({ children }: { children: React.ReactNode }) {
  return <h3 className="text-xs font-extrabold text-[#163242]">{children}</h3>;
}

function DraftView({
  result: d,
  onSeek,
  footer,
}: {
  result: SpeakingDraft;
  onSeek: (ts: string) => void;
  footer: React.ReactNode;
}) {
  const otherKind = d.audioOk && d.heardKind !== "other" && d.heardKind !== d.mode;
  return (
    <div className="space-y-4 text-xs leading-relaxed text-[#355464]">
      {!d.audioOk && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 font-semibold text-amber-900">
          Máy không chấm được bài này. {d.audioNote}
        </p>
      )}
      {otherKind && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 font-semibold text-amber-900">
          File này nghe giống bài{" "}
          {d.heardKind === "drill" ? "đọc âm, đọc từ" : "trả lời câu hỏi"}. Bấm “Nghe lại” và đổi
          loại bài nếu bạn chọn nhầm.
        </p>
      )}
      {d.summary && <p className="text-sm text-[#163242]">{d.summary}</p>}

      {d.bands.length > 0 && (
        <div className="space-y-2">
          <Title>Band ước lượng</Title>
          <dl className="space-y-2">
            {d.bands.map((b) => (
              <div key={b.key} className="flex gap-3">
                <dt className="w-28 shrink-0 whitespace-nowrap">
                  <span className="block text-lg font-extrabold leading-tight text-[#163242]">
                    {b.band}
                  </span>
                  <span className="font-bold text-[#527182]">
                    {BAND_LABEL[b.key]} ({b.key})
                  </span>
                </dt>
                <dd className="min-w-0">
                  {b.why}
                  {b.confidence === "thấp" && <Unsure />}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {d.good.length > 0 && (
        <div className="space-y-1.5">
          <Title>Làm tốt</Title>
          <ul className="list-disc space-y-1 pl-4">
            {d.good.map((g, i) => (
              <li key={i}>{g}</li>
            ))}
          </ul>
        </div>
      )}

      {d.fixes.length > 0 && (
        <div className="space-y-2">
          <Title>Ngữ pháp, từ vựng ({d.fixes.length})</Title>
          <ul className="space-y-2.5">
            {d.fixes.map((f, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <Mark at={f.at} onSeek={onSeek} />
                <p className="min-w-0">
                  <span className="text-[#163242]">“{f.said}”</span>
                  {!f.sure && <Unsure />}
                  <br />
                  <strong className="text-emerald-800">{f.better}</strong>
                  {f.why && <span> ({f.why})</span>}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {d.audioOk && (
        <div className="space-y-2">
          <Title>Phát âm ({d.pron.length})</Title>
          {d.pron.length === 0 ? (
            <p>Không nghe thấy lỗi đáng kể.</p>
          ) : (
            <ul className="space-y-2.5">
              {d.pron.map((p, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <Mark at={p.at} onSeek={onSeek} />
                  <p className="min-w-0">
                    <strong className="text-[#163242]">{p.word}</strong>{" "}
                    {p.heard && <span>nghe thành {p.heard}</span>}
                    {p.should && (
                      <span>
                        , nên là <strong className="text-emerald-800">{p.should}</strong>
                      </span>
                    )}
                    {!p.sure && <Unsure />}
                    {p.note && <span className="block">{p.note}</span>}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {d.missed.length > 0 && (
        <div className="space-y-1">
          <Title>Chưa đọc</Title>
          <p>{d.missed.join(", ")}</p>
        </div>
      )}

      {d.relisten.length > 0 && (
        <div className="space-y-2">
          <Title>Nên tự nghe lại trước khi chốt</Title>
          <ul className="space-y-2">
            {d.relisten.map((r, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <Mark at={r.at} onSeek={onSeek} />
                <span className="min-w-0">{r.why}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {(d.transcript || d.delivery) && d.audioOk && (
        <details className="rounded-2xl border border-[#d8eeee] bg-[#fafefe] px-4 py-3">
          <summary className="cursor-pointer font-extrabold text-[#0f766e]">
            {d.delivery ? "Nhịp nói và lời chép lại" : "Lời chép lại"}
          </summary>
          {d.delivery && (
            <dl className="mt-3 space-y-1.5">
              {(
                [
                  ["Ngắt cụm", d.delivery.chunking],
                  ["Nhịp", d.delivery.rhythm],
                  ["Nhấn câu", d.delivery.stress],
                  ["Ngữ điệu", d.delivery.intonation],
                ] as const
              )
                .filter(([, text]) => text)
                .map(([label, text]) => (
                  <div key={label}>
                    <dt className="inline font-bold text-[#163242]">{label}: </dt>
                    <dd className="inline">{text}</dd>
                  </div>
                ))}
            </dl>
          )}
          {d.transcript && <p className="mt-3 whitespace-pre-line">{d.transcript}</p>}
        </details>
      )}

      {footer}
    </div>
  );
}
