"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, RotateCcw, Volume2, X } from "lucide-react";
import type { RaceGhost, VocabItem } from "@/lib/vocab/server";
import { dueLabel, gameName, gapSentence, ON_TIME_XP, overlaps, VOCAB_GAMES, type SrsSummary, type VocabBadgeDef, type VocabGameId } from "@/lib/vocab/shared";
import { ApiError, BadgeMedal, Confetti, MuteButton, PlaneIcon, SpeakButton, api, canSpeak, formatXu, sfx, shortName, shuffle, speak } from "./ui";

/* ------------------------------------------------------------------ */
/* Which games a set can play                                          */
/* ------------------------------------------------------------------ */

export function gameAvailability(items: VocabItem[]): Record<VocabGameId, string | null> {
  const n = items.length;
  const gaps = items.filter((i) => gapSentence(i.term, i.example)).length;
  const letters = items.filter((i) => {
    const l = i.term.replace(/[^a-zA-Z]/g, "").length;
    return l >= 2 && l <= 20;
  }).length;
  return {
    flash: n >= 1 ? null : "Bộ từ trống",
    mcq: n >= 2 ? null : "Cần ít nhất 2 từ",
    match: n >= 2 ? null : "Cần ít nhất 2 từ",
    listen: n >= 1 ? null : "Bộ từ trống",
    anagram: letters >= 1 ? null : "Không có từ hợp để đảo chữ",
    gap: gaps >= 1 && n >= 2 ? null : "Cần câu ví dụ có chứa từ",
    race: n >= 4 ? null : "Cần ít nhất 4 từ",
    review: null,
  };
}

/* ------------------------------------------------------------------ */
/* Questions                                                           */
/* ------------------------------------------------------------------ */

type ChoiceQ = {
  kind: "choice";
  itemId: string;
  label: string;
  prompt: string;
  promptIsWord: boolean;
  sub?: string;
  options: string[];
  answer: number;
  speakText?: string;
  reveal?: string;
};
type TypeQ = {
  kind: "type";
  itemId: string;
  label: string;
  prompt: string;
  sub?: string;
  answer: string;
  /** other words of the set with the same meaning: also right when only the meaning is shown */
  alsoRight?: string[];
  speakText?: string;
  audioFirst?: boolean;
};
/** Enough of a word to serve as a wrong choice. */
type Word = { id: string; term: string; meaning: string };
type Question = ChoiceQ | TypeQ;

function distinctOthers(pool: string[], correct: string, n: number): string[] {
  const seen = new Set([correct.toLowerCase()]);
  const out: string[] = [];
  for (const v of shuffle(pool)) {
    const k = v.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(v);
    if (out.length >= n) break;
  }
  return out;
}

/** Words that make fair wrong choices: none of them could also be right. */
function rivals(item: VocabItem, words: Word[]): Word[] {
  const others = words.filter((w) => w.id !== item.id);
  const fair = others.filter((w) => !overlaps(w, item));
  return fair.length > 0 ? fair : others;
}

function choiceQ(item: VocabItem, words: Word[], dir: "term" | "meaning"): ChoiceQ {
  const toMeaning = dir === "term";
  const correct = toMeaning ? item.meaning : item.term;
  const pool = rivals(item, words).map((w) => (toMeaning ? w.meaning : w.term));
  const options = shuffle([correct, ...distinctOthers(pool, correct, 3)]);
  return {
    kind: "choice",
    itemId: item.id,
    label: toMeaning ? "CHỌN NGHĨA ĐÚNG" : "TỪ NÀO CÓ NGHĨA NÀY?",
    prompt: toMeaning ? item.term : item.meaning,
    promptIsWord: toMeaning,
    sub: toMeaning ? [item.ipa, item.pos].filter(Boolean).join(" · ") : item.pos || undefined,
    options,
    answer: options.indexOf(correct),
    speakText: toMeaning ? item.term : undefined,
    reveal: toMeaning ? undefined : item.term,
  };
}

function gapQ(item: VocabItem, words: Word[]): ChoiceQ | null {
  const sentence = gapSentence(item.term, item.example);
  if (!sentence) return null;
  const options = shuffle([item.term, ...distinctOthers(rivals(item, words).map((w) => w.term), item.term, 3)]);
  return {
    kind: "choice",
    itemId: item.id,
    label: "ĐIỀN TỪ VÀO CHỖ TRỐNG",
    prompt: sentence,
    promptIsWord: false,
    sub: `Gợi ý: ${item.meaning}`,
    options,
    answer: options.indexOf(item.term),
    reveal: item.example,
  };
}

function typeQ(item: VocabItem, audio: boolean, words: Word[] = []): TypeQ {
  return {
    kind: "type",
    itemId: item.id,
    label: audio ? "NGHE VÀ GÕ LẠI TỪ" : "GÕ TỪ TIẾNG ANH",
    prompt: item.meaning,
    sub: item.pos ? `(${item.pos})` : undefined,
    answer: item.term,
    alsoRight: audio ? [] : words.filter((w) => w.id !== item.id && overlaps(w, item)).map((w) => w.term),
    speakText: item.term,
    audioFirst: audio,
  };
}

/**
 * Spaced-repetition order: words due for review first (lowest box first),
 * then new words, then words not due yet (soonest first). Ties are random.
 */
export function srsOrder(items: VocabItem[]): VocabItem[] {
  const now = new Date().toISOString();
  const mixed = shuffle(items);
  const due = mixed.filter((i) => i.due && i.due <= now).sort((a, b) => a.box - b.box);
  const fresh = mixed.filter((i) => !i.due);
  const later = mixed.filter((i) => i.due && i.due > now).sort((a, b) => (a.due! < b.due! ? -1 : a.due! > b.due! ? 1 : 0));
  return [...due, ...fresh, ...later];
}

/** Take the `n` words that most need practice, then mix them up. */
function pick(items: VocabItem[], n: number): VocabItem[] {
  return shuffle(srsOrder(items).slice(0, n));
}

/** The same question again, options reshuffled: for a word just missed. */
function askAgain(q: Question): Question {
  const label = q.label.startsWith("HỎI LẠI") ? q.label : `HỎI LẠI · ${q.label}`;
  if (q.kind === "type") return { ...q, label };
  const options = shuffle(q.options);
  return { ...q, label, options, answer: options.indexOf(q.options[q.answer]) };
}

function buildQuestions(game: VocabGameId, items: VocabItem[], extra: Word[] = []): Question[] {
  if (items.length === 0) return [];
  const list = shuffle(items);
  if (game === "mcq") return pick(items, 20).map((it, i) => choiceQ(it, items, i % 3 === 2 ? "meaning" : "term"));
  if (game === "gap") {
    const withGap = items.filter((it) => gapSentence(it.term, it.example));
    return pick(withGap, 15).map((it) => gapQ(it, items)).filter((q): q is ChoiceQ => Boolean(q));
  }
  if (game === "listen") return pick(items, 15).map((it) => typeQ(it, canSpeak()));
  if (game === "review") {
    const words: Word[] = [...items, ...extra];
    return list.map((it, i) => (words.length >= 2 && i % 2 === 0 ? choiceQ(it, words, "term") : typeQ(it, false, words)));
  }
  if (game === "race") {
    const out: Question[] = [];
    while (out.length < 150) {
      for (const it of shuffle(items)) out.push(choiceQ(it, items, Math.random() < 0.7 ? "term" : "meaning"));
    }
    return out.slice(0, 150);
  }
  return [];
}

function sameAnswer(a: string, b: string): boolean {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[’`]/g, "'")
      .replace(/[.,!?;:"()]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  const x = norm(a);
  const y = norm(b);
  return x === y || x === y.replace(/^to /, "") || x.replace(/^to /, "") === y;
}

/* ------------------------------------------------------------------ */
/* The play screen                                                     */
/* ------------------------------------------------------------------ */

type PlayResult = {
  xp: number;
  xpTotal: number;
  streak: number;
  mastered: number;
  newBadges: VocabBadgeDef[];
  beatAll: boolean;
  note: string;
  srs?: SrsSummary;
};

/** Waits before sending an unsaved play again; after the last one the student gets a button. */
const RETRY_WAITS = [1500, 4000];

const RACE_SECONDS = 60;
const RACE_FINISH = 30;

export function VocabPlay({
  setId,
  game,
  classId,
  preview = false,
  backHref,
  setHrefBase,
}: {
  setId: string | null;
  game: VocabGameId;
  classId: string | null;
  preview?: boolean;
  backHref: string;
  setHrefBase: string;
}) {
  const [items, setItems] = useState<VocabItem[] | null>(null);
  const [extraWords, setExtraWords] = useState<Word[]>([]);
  const [title, setTitle] = useState("");
  const [ghosts, setGhosts] = useState<RaceGhost[]>([]);
  const [error, setError] = useState("");
  const [phase, setPhase] = useState<"loading" | "countdown" | "play" | "done">("loading");
  const [round, setRound] = useState(0);
  const [countdown, setCountdown] = useState(3);

  const stats = useRef({ correct: 0, total: 0, combo: 0, maxCombo: 0, started: 0, ended: 0, results: [] as Array<{ itemId: string; ok: boolean }> });
  const [, force] = useState(0);
  const [comboFlash, setComboFlash] = useState(0);
  const [result, setResult] = useState<PlayResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [confetti, setConfetti] = useState(0);
  const [saveError, setSaveError] = useState("");
  // The play to save. Its id goes with every attempt, so the server counts it once.
  const pending = useRef<{ playId: string; body: string; celebrate: boolean } | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (game === "review") {
          const r = await api<{ items: VocabItem[]; pool: Word[] }>("/api/vocab/review");
          if (!alive) return;
          setExtraWords(r.pool);
          setItems(r.items);
          setTitle("Ôn từ cần ôn");
        } else if (setId) {
          const q = classId ? `?class=${encodeURIComponent(classId)}` : "";
          const r = await api<{ set: { title: string }; items: VocabItem[]; ghosts: RaceGhost[] }>(`/api/vocab/sets/${encodeURIComponent(setId)}${q}`);
          if (!alive) return;
          setItems(r.items);
          setTitle(r.set.title);
          setGhosts(r.ghosts);
        } else {
          setError("Thiếu bộ từ.");
        }
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "Không tải được bộ từ.");
      }
    })();
    return () => {
      alive = false;
    };
  }, [setId, game, classId]);

  const start = useCallback(() => {
    stats.current = { correct: 0, total: 0, combo: 0, maxCombo: 0, started: Date.now(), ended: 0, results: [] };
    pending.current = null;
    setResult(null);
    setSaving(false);
    setSaveError("");
    setRound((r) => r + 1);
    if (game === "race") {
      setCountdown(3);
      setPhase("countdown");
    } else {
      setPhase("play");
    }
  }, [game]);

  useEffect(() => {
    if (items && items.length > 0 && phase === "loading") start();
  }, [items, phase, start]);

  useEffect(() => {
    if (phase !== "countdown") return;
    if (countdown <= 0) {
      stats.current.started = Date.now();
      setPhase("play");
      return;
    }
    sfx("tap");
    const t = window.setTimeout(() => setCountdown((c) => c - 1), 750);
    return () => window.clearTimeout(t);
  }, [phase, countdown]);

  const onAnswer = useCallback((itemId: string, ok: boolean) => {
    const s = stats.current;
    s.total += 1;
    s.results.push({ itemId, ok });
    if (ok) {
      s.correct += 1;
      s.combo += 1;
      s.maxCombo = Math.max(s.maxCombo, s.combo);
      if (s.combo >= 3 && s.combo % 5 === 0) {
        sfx("combo");
        setComboFlash((n) => n + 1);
      } else sfx("ok");
    } else {
      s.combo = 0;
      sfx("bad");
    }
    force((n) => n + 1);
  }, []);

  const save = useCallback(async () => {
    const play = pending.current;
    if (!play) return;
    const current = () => pending.current?.playId === play.playId;
    setSaving(true);
    setSaveError("");
    for (let attempt = 0; ; attempt++) {
      try {
        const r = await api<PlayResult>("/api/vocab/plays", { method: "POST", body: play.body });
        if (!current()) return; // a new round has started; the play is saved all the same
        setResult(r);
        setSaving(false);
        if (r.newBadges.length > 0 || r.beatAll || play.celebrate) {
          setConfetti((n) => n + 1);
          sfx("win");
        }
        return;
      } catch (e) {
        const refused = e instanceof ApiError && e.status < 500;
        if (!refused && attempt < RETRY_WAITS.length) {
          await new Promise((done) => window.setTimeout(done, RETRY_WAITS[attempt]));
          continue;
        }
        if (!current()) return;
        setSaving(false);
        setSaveError(e instanceof ApiError ? e.message : "Mạng đang yếu nên chưa lưu được lượt này. Đừng tắt trang, bấm Lưu lại khi có mạng nhé.");
        return;
      }
    }
  }, []);

  const onFinish = useCallback(() => {
    const s = stats.current;
    if (s.ended) return;
    s.ended = Date.now();
    setPhase("done");
    if (s.total === 0) return;
    if (preview) {
      sfx("win");
      return;
    }
    // A phone that slept through the end of a race reports more than the 60 seconds played.
    const elapsed = s.ended - s.started;
    const playId = newPlayId();
    pending.current = {
      playId,
      celebrate: s.total >= 5 && s.correct === s.total,
      body: JSON.stringify({
        playId,
        setId: game === "review" ? null : setId,
        classId,
        game,
        correct: s.correct,
        total: s.total,
        maxCombo: s.maxCombo,
        durationMs: game === "race" ? Math.min(elapsed, RACE_SECONDS * 1000) : elapsed,
        results: s.results,
      }),
    };
    void save();
  }, [preview, game, setId, classId, save]);

  const playable = items ?? [];
  const avail = useMemo(() => gameAvailability(playable), [playable]);
  const questions = useMemo(
    () => (["mcq", "gap", "listen", "review", "race"].includes(game) ? buildQuestions(game, playable, extraWords) : []),
    // a new round reshuffles
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [game, playable, extraWords, round]
  );

  const s = stats.current;

  if (error) return <PlayShell title="Đua từ vựng" backHref={backHref}><ErrorBox text={error} backHref={backHref} /></PlayShell>;
  if (!items) return <PlayShell title="Đang tải…" backHref={backHref}><div className="h-64 animate-pulse rounded-3xl bg-white" /></PlayShell>;
  if (items.length === 0 || avail[game]) {
    const text = game === "review" ? "Chưa có từ nào đến hạn ôn. Giỏi lắm!" : avail[game] ?? "Bộ từ trống.";
    return (
      <PlayShell title={title} backHref={backHref}>
        <ErrorBox text={`${gameName(game)}: ${text}`} backHref={backHref} />
      </PlayShell>
    );
  }

  return (
    <PlayShell
      title={`${gameName(game)} · ${title}`}
      backHref={backHref}
      hud={
        phase === "play" && game !== "flash" && game !== "race" ? (
          <span className="rounded-full bg-white/20 px-3 py-1 text-[13px] font-extrabold">
            {s.correct}/{s.total} đúng{s.combo >= 2 ? ` · combo x${s.combo}` : ""}
          </span>
        ) : null
      }
    >
      <Confetti burst={confetti} />
      {preview && phase !== "done" && (
        <p className="mb-3 rounded-2xl bg-[#FFF4DE] px-4 py-2 text-center text-[13px] font-bold text-[#7A4A00]">Chơi thử của thầy cô — không tính điểm</p>
      )}

      {phase === "countdown" && (
        <div className="flex h-72 items-center justify-center">
          <span key={`count-${countdown}`} className="vocab-pop text-7xl font-extrabold text-[#1757BD]">{countdown > 0 ? countdown : "Bay!"}</span>
        </div>
      )}

      {phase === "play" && game === "race" && (
        <RaceTrack ghosts={ghosts} correct={s.correct} startedAt={s.started} onTimeUp={onFinish} combo={s.combo} />
      )}

      {phase === "play" && (game === "mcq" || game === "gap" || game === "listen" || game === "review" || game === "race") && (
        <QuizRunner key={`quiz-${round}`} questions={questions} onAnswer={onAnswer} onFinish={onFinish} fast={game === "race"} />
      )}
      {phase === "play" && game === "flash" && <FlashGame key={`flash-${round}`} items={playable} onAnswer={onAnswer} onFinish={onFinish} />}
      {phase === "play" && game === "match" && <MatchGame key={`match-${round}`} items={playable} onAnswer={onAnswer} onFinish={onFinish} />}
      {phase === "play" && game === "anagram" && <AnagramGame key={`anagram-${round}`} items={playable} onAnswer={onAnswer} onFinish={onFinish} />}

      {phase === "play" && comboFlash > 0 && s.combo >= 5 && (
        <div key={`combo-${comboFlash}`} className="vocab-pop pointer-events-none fixed left-1/2 top-24 z-40 -translate-x-1/2 rounded-2xl border border-[#F5C66B] bg-[#FFF4DE] px-5 py-2 text-lg font-extrabold text-[#9A5B00] shadow-lg">
          Combo x{s.combo}!
        </div>
      )}

      {phase === "done" && (
        <Results
          game={game}
          preview={preview}
          correct={s.correct}
          total={s.total}
          maxCombo={s.maxCombo}
          seconds={Math.round(((s.ended || Date.now()) - s.started) / 1000)}
          wrong={uniqueWrong(s.results, playable)}
          result={result}
          saving={saving}
          saveError={saveError}
          onSaveAgain={save}
          onAgain={start}
          setHref={game === "review" ? backHref : setHrefBase}
          backHref={backHref}
        />
      )}
    </PlayShell>
  );
}

function newPlayId(): string {
  // randomUUID needs https; a random string is enough where it is missing
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}

function uniqueWrong(results: Array<{ itemId: string; ok: boolean }>, items: VocabItem[]): VocabItem[] {
  const ids = new Set(results.filter((r) => !r.ok).map((r) => r.itemId));
  return items.filter((i) => ids.has(i.id));
}

function PlayShell({ title, backHref, hud, children }: { title: string; backHref: string; hud?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-2xl">
      <div className="vocab-sky mb-4 flex items-center gap-2 rounded-[24px] px-3 py-3 text-white sm:px-4">
        <Link href={backHref} aria-label="Thoát" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/20 hover:bg-white/30">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-[16px] font-extrabold sm:text-[17px]">{title}</h1>
        {hud}
        <MuteButton />
      </div>
      {children}
    </div>
  );
}

function ErrorBox({ text, backHref }: { text: string; backHref: string }) {
  return (
    <div className="rounded-3xl border border-[#DCE8F8] bg-white p-6 text-center">
      <p className="font-bold text-[#10243F]">{text}</p>
      <Link href={backHref} className="btn-primary-sm mt-4">
        Quay lại
      </Link>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Quiz: choice + typing questions (Chọn nghĩa, Điền câu, Nghe, Ôn, Đua) */
/* ------------------------------------------------------------------ */

function QuizRunner({
  questions,
  onAnswer,
  onFinish,
  fast = false,
}: {
  questions: Question[];
  onAnswer: (itemId: string, ok: boolean) => void;
  onFinish: () => void;
  fast?: boolean;
}) {
  // A word answered wrong comes back a few questions later (once), so it is
  // retrieved again before the play ends. The race keeps its fixed stream.
  const queueRef = useRef<Question[]>(questions);
  const retried = useRef(new Set<string>());
  const [, setQueueSize] = useState(questions.length);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [typed, setTyped] = useState("");
  const [typedResult, setTypedResult] = useState<null | boolean>(null);
  const [shake, setShake] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const q = queueRef.current[idx];
  const total = queueRef.current.length;
  const locked = picked !== null || typedResult !== null;

  const missed = useCallback(
    (cur: Question) => {
      if (fast || retried.current.has(cur.itemId)) return;
      retried.current.add(cur.itemId);
      const list = queueRef.current;
      const at = Math.min(idx + 3, list.length);
      queueRef.current = [...list.slice(0, at), askAgain(cur), ...list.slice(at)];
      setQueueSize(queueRef.current.length);
    },
    [fast, idx]
  );

  const next = useCallback(() => {
    setPicked(null);
    setTyped("");
    setTypedResult(null);
    if (idx + 1 >= queueRef.current.length) onFinish();
    else setIdx(idx + 1);
  }, [idx, onFinish]);

  useEffect(() => {
    if (!q) return;
    if (q.kind === "type") {
      if (q.audioFirst && q.speakText) window.setTimeout(() => speak(q.speakText!), 250);
      window.setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [q]);

  const choose = useCallback(
    (i: number) => {
      if (!q || q.kind !== "choice" || locked) return;
      setPicked(i);
      const ok = i === q.answer;
      if (!ok) {
        setShake((n) => n + 1);
        missed(q);
      }
      onAnswer(q.itemId, ok);
      window.setTimeout(next, fast ? (ok ? 260 : 700) : ok ? 650 : 1400);
    },
    [q, locked, onAnswer, next, fast, missed]
  );

  const submitTyped = () => {
    if (!q || q.kind !== "type" || locked || !typed.trim()) return;
    const ok = [q.answer, ...(q.alsoRight ?? [])].some((a) => sameAnswer(typed, a));
    setTypedResult(ok);
    if (!ok) {
      setShake((n) => n + 1);
      missed(q);
    }
    onAnswer(q.itemId, ok);
    if (ok) window.setTimeout(next, 700);
  };

  useEffect(() => {
    if (!q || q.kind !== "choice") return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && typeof t.matches === "function" && t.matches("input, textarea")) return;
      const n = Number(e.key);
      if (n >= 1 && n <= q.options.length) choose(n - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [q, choose]);

  if (!q) return null;

  return (
    <div>
      {!fast && (
        <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-[#E3EDFB]" aria-hidden="true">
          <div className="h-full rounded-full bg-[#226CE0] transition-[width]" style={{ width: `${(idx / total) * 100}%` }} />
        </div>
      )}
      <div key={`${idx}-${shake}`} className={`rounded-[24px] border border-[#DCE8F8] bg-white px-4 py-6 text-center sm:px-6 ${shake ? "vocab-shake" : ""}`}>
        <p className="text-[12px] font-extrabold tracking-wider text-[#4B6584]">{q.label}</p>
        {q.kind === "choice" ? (
          <>
            <p className={q.promptIsWord ? "vocab-word mt-2 text-[34px] leading-tight text-[#10243F] sm:text-[40px]" : "mt-3 text-[19px] font-bold leading-snug text-[#10243F]"}>
              {q.prompt}
            </p>
            {q.sub && <p className="mt-1.5 text-[13px] text-[#4B6584]">{q.sub}</p>}
            {q.speakText && (
              <div className="mt-2 flex justify-center">
                <SpeakButton text={q.speakText} />
              </div>
            )}
          </>
        ) : (
          <>
            {q.audioFirst ? (
              <div className="mt-3 flex justify-center gap-2">
                <button type="button" onClick={() => speak(q.speakText!)} className="btn-mint inline-flex items-center gap-2 rounded-full px-5 text-[15px] font-extrabold">
                  <Volume2 className="h-5 w-5" aria-hidden="true" /> Nghe lại
                </button>
                <button type="button" onClick={() => speak(q.speakText!, true)} className="btn-ghost-sm">
                  Nghe chậm
                </button>
              </div>
            ) : null}
            <p className="mt-3 text-[19px] font-bold text-[#10243F]">
              {q.audioFirst ? <span className="text-[14px] font-semibold text-[#4B6584]">Nghĩa: </span> : null}
              {q.prompt}
            </p>
            {q.sub && <p className="mt-1 text-[13px] text-[#4B6584]">{q.sub}</p>}
          </>
        )}
      </div>

      {q.kind === "choice" ? (
        <div className="mt-3 grid gap-2.5">
          {q.options.map((opt, i) => {
            const isAnswer = i === q.answer;
            const state = picked === null ? "idle" : isAnswer ? "right" : picked === i ? "wrong" : "dim";
            return (
              <button
                key={`${idx}-${i}`}
                type="button"
                disabled={locked}
                onClick={() => choose(i)}
                className={`flex min-h-[52px] items-center gap-3 rounded-2xl border px-4 py-2.5 text-left text-[15px] transition ${
                  state === "right"
                    ? "border-2 border-[#2EB872] bg-[#E5F8EE] font-extrabold text-[#10243F]"
                    : state === "wrong"
                    ? "border-2 border-[#E5484D] bg-[#FDECEC] font-bold text-[#10243F]"
                    : state === "dim"
                    ? "border-[#EEF3FA] bg-white text-[#8396AE]"
                    : "border-[#DCE8F8] bg-white font-semibold text-[#10243F] hover:border-[#226CE0]"
                }`}
              >
                <span className="hidden h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#EEF5FF] text-[12px] font-extrabold text-[#4B6584] sm:flex" aria-hidden="true">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1">{opt}</span>
                {state === "right" && <Check className="h-5 w-5 shrink-0 text-[#2EB872]" aria-hidden="true" />}
                {state === "wrong" && <X className="h-5 w-5 shrink-0 text-[#E5484D]" aria-hidden="true" />}
              </button>
            );
          })}
          {picked !== null && picked !== q.answer && q.reveal && !fast && (
            <p className="rounded-2xl bg-[#F3F8FF] px-4 py-2 text-center text-[14px] text-[#10243F]">
              Đáp án: <strong>{q.reveal}</strong>
            </p>
          )}
        </div>
      ) : (
        <form
          className="mt-3 flex flex-col gap-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            submitTyped();
          }}
        >
          <label className="sr-only" htmlFor="vocab-type">
            Gõ từ tiếng Anh
          </label>
          <input
            id="vocab-type"
            ref={inputRef}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            disabled={typedResult !== null}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="Gõ từ tiếng Anh…"
            className={`min-h-[54px] rounded-2xl border-2 bg-white px-4 text-center text-[20px] font-bold text-[#10243F] outline-none ${
              typedResult === true ? "border-[#2EB872]" : typedResult === false ? "border-[#E5484D]" : "border-[#DCE8F8] focus:border-[#226CE0]"
            }`}
          />
          {typedResult === false ? (
            <div className="flex flex-col gap-2 rounded-2xl bg-[#FDECEC] px-4 py-3 text-center">
              <p className="text-[14px] text-[#10243F]">
                Đáp án đúng: <strong className="vocab-word text-[20px]">{q.answer}</strong>
              </p>
              <button type="button" onClick={next} className="btn-tangerine mx-auto rounded-full px-6 text-[15px] font-extrabold" autoFocus>
                Câu tiếp
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-[1fr_2fr] gap-2">
              <button
                type="button"
                disabled={locked}
                onClick={() => {
                  setTypedResult(false);
                  missed(q);
                  onAnswer(q.itemId, false);
                }}
                className="btn-ghost-sm min-h-[48px]"
              >
                Bỏ qua
              </button>
              <button type="submit" disabled={locked || !typed.trim()} className="btn-tangerine rounded-full text-[15px] font-extrabold">
                Kiểm tra
              </button>
            </div>
          )}
        </form>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Race track: my plane against classmates' best runs                  */
/* ------------------------------------------------------------------ */

function RaceTrack({
  ghosts,
  correct,
  startedAt,
  onTimeUp,
  combo,
}: {
  ghosts: RaceGhost[];
  correct: number;
  startedAt: number;
  onTimeUp: () => void;
  combo: number;
}) {
  const [now, setNow] = useState(Date.now());
  const done = useRef(false);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, []);
  const elapsed = Math.min(RACE_SECONDS, (now - startedAt) / 1000);
  const left = Math.max(0, Math.ceil(RACE_SECONDS - elapsed));
  useEffect(() => {
    if (left <= 0 && !done.current) {
      done.current = true;
      onTimeUp();
    }
  }, [left, onTimeUp]);

  const lanes = [
    { name: "Em", pos: correct / RACE_FINISH, color: "#FFFFFF", me: true },
    ...ghosts.map((g) => ({
      name: g.isMe ? g.name : shortName(g.name),
      pos: (g.correct * (elapsed / RACE_SECONDS)) / RACE_FINISH,
      color: g.isMe ? "#FFE2A8" : g.color,
      me: false,
    })),
  ];

  return (
    <div className="vocab-sky mb-3 rounded-[24px] px-4 py-3 text-white">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[13px] font-extrabold">
          {correct} đúng{combo >= 2 ? ` · combo x${combo}` : ""}
        </span>
        <span className={`rounded-full bg-white px-3 py-0.5 text-[20px] font-extrabold ${left <= 10 ? "text-[#E5484D]" : "text-[#1757BD]"}`} aria-live="off">
          0:{String(left).padStart(2, "0")}
        </span>
      </div>
      <div className="flex flex-col gap-1.5">
        {lanes.map((l, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className={`w-[76px] shrink-0 truncate text-[12px] ${l.me ? "font-extrabold" : "font-semibold text-white/90"}`}>{l.name}</span>
            <div className="relative h-6 flex-1 rounded-full bg-white/18">
              <div className="absolute inset-y-0 right-1 my-auto h-4 w-1 rounded bg-white/50" aria-hidden="true" />
              <div
                className={`absolute top-[3px] transition-[left] duration-300 ${l.me ? "vocab-bob" : ""}`}
                style={{ left: `calc(${Math.min(1, l.pos) * 100}% - ${Math.min(1, l.pos) * 20}px)` }}
              >
                <PlaneIcon color={l.color} size={l.me ? 20 : 17} />
              </div>
            </div>
          </div>
        ))}
      </div>
      {ghosts.length === 0 && <p className="mt-2 text-[12px] text-white/90">Chưa bạn nào đua bộ này — em là người mở đường!</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Lật thẻ                                                            */
/* ------------------------------------------------------------------ */

function FlashGame({ items, onAnswer, onFinish }: { items: VocabItem[]; onAnswer: (id: string, ok: boolean) => void; onFinish: () => void }) {
  const [deck, setDeck] = useState(() => pick(items, 40));
  const [again] = useState(() => new Set<string>());
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const card = deck[idx];
  if (!card) return null;

  const answer = (ok: boolean) => {
    onAnswer(card.id, ok);
    setFlipped(false);
    // "Chưa thuộc" → the card comes back once at the end of the deck.
    const nextDeck = !ok && !again.has(card.id) ? [...deck, card] : deck;
    if (nextDeck !== deck) {
      again.add(card.id);
      setDeck(nextDeck);
    }
    if (idx + 1 >= nextDeck.length) onFinish();
    else setIdx(idx + 1);
  };

  return (
    <div>
      <p className="mb-2 text-center text-[13px] font-bold text-[#4B6584]">
        Thẻ {idx + 1}/{deck.length} · chạm thẻ để lật
      </p>
      <div
        key={`${idx}-${flipped}`}
        role="button"
        tabIndex={0}
        aria-label={flipped ? "Mặt sau thẻ, chạm để lật lại" : "Mặt trước thẻ, chạm để xem nghĩa"}
        onClick={() => setFlipped((f) => !f)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setFlipped((f) => !f);
          }
        }}
        className="vocab-flip flex min-h-[280px] cursor-pointer flex-col items-center justify-center gap-3 rounded-[28px] border border-[#DCE8F8] bg-white px-6 py-8 text-center shadow-[0_18px_36px_-22px_rgba(16,36,63,.4)]"
      >
        {!flipped ? (
          <>
            <span className="vocab-word text-[40px] leading-tight text-[#10243F]">{card.term}</span>
            {(card.ipa || card.pos) && <span className="text-[14px] text-[#4B6584]">{[card.ipa, card.pos].filter(Boolean).join(" · ")}</span>}
            <SpeakButton text={card.term} />
          </>
        ) : (
          <>
            <span className="text-[24px] font-extrabold text-[#10243F]">{card.meaning}</span>
            {card.example && <span className="max-w-md text-[15px] italic text-[#4B6584]">“{card.example}”</span>}
            <span className="vocab-word text-[18px] text-[#1757BD]">{card.term}</span>
          </>
        )}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <button type="button" onClick={() => answer(false)} className="min-h-[52px] rounded-2xl border border-[#F5C2C7] bg-white text-[15px] font-extrabold text-[#9B1F45] hover:bg-[#FDECEC]">
          Chưa thuộc
        </button>
        <button type="button" onClick={() => answer(true)} className="min-h-[52px] rounded-2xl border-2 border-[#2EB872] bg-[#E5F8EE] text-[15px] font-extrabold text-[#11663D] hover:bg-[#D3F3E2]">
          Đã thuộc
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Ghép cặp                                                           */
/* ------------------------------------------------------------------ */

/** Can these words and meanings still be paired up completely? (at most 6 a side) */
function pairable(words: VocabItem[], meanings: VocabItem[]): boolean {
  if (words.length === 0) return true;
  const [w, ...rest] = words;
  return meanings.some((m) => overlaps(w, m) && pairable(rest, meanings.filter((x) => x !== m)));
}

function MatchGame({ items, onAnswer, onFinish }: { items: VocabItem[]; onAnswer: (id: string, ok: boolean) => void; onFinish: () => void }) {
  const rounds = useMemo(() => {
    const list = pick(items, 20);
    const out: VocabItem[][] = [];
    for (let i = 0; i < list.length; i += 5) out.push(list.slice(i, i + 5));
    // never leave a lone pair in the last round
    if (out.length > 1 && out[out.length - 1].length < 2) out[out.length - 2].push(...out.pop()!);
    return out;
  }, [items]);
  const [r, setR] = useState(0);
  const round = rounds[r] ?? [];
  const lefts = useMemo(() => shuffle(round), [round]);
  const rights = useMemo(() => shuffle(round), [round]);
  const [left, setLeft] = useState<string | null>(null);
  const [right, setRight] = useState<string | null>(null);
  // Two words may share a meaning, so each side keeps its own list of finished tiles.
  const [matched, setMatched] = useState<{ l: string[]; r: string[] }>({ l: [], r: [] });
  const [failed, setFailed] = useState<Set<string>>(new Set());
  const [bad, setBad] = useState<{ l: string; r: string } | null>(null);

  useEffect(() => {
    if (!left || !right) return;
    const word = round.find((i) => i.id === left)!;
    const meaning = round.find((i) => i.id === right)!;
    // Another word's tile is fine too when it means the same, as long as the
    // tiles left over can still all be paired (so a round never gets stuck).
    const fits =
      overlaps(word, meaning) &&
      pairable(
        round.filter((i) => i.id !== left && !matched.l.includes(i.id)),
        round.filter((i) => i.id !== right && !matched.r.includes(i.id))
      );
    if (fits) {
      const ok = !failed.has(left);
      onAnswer(left, ok);
      const next = { l: [...matched.l, left], r: [...matched.r, right] };
      setMatched(next);
      setLeft(null);
      setRight(null);
      if (next.l.length === round.length) {
        window.setTimeout(() => {
          if (r + 1 >= rounds.length) onFinish();
          else {
            setR(r + 1);
            setMatched({ l: [], r: [] });
          }
        }, 450);
      }
    } else {
      setFailed((f) => new Set(f).add(left).add(right));
      setBad({ l: left, r: right });
      sfx("bad");
      const t = window.setTimeout(() => {
        setBad(null);
        setLeft(null);
        setRight(null);
      }, 550);
      return () => window.clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left, right]);

  const tile = (id: string, text: string, side: "l" | "r", isWord: boolean) => {
    const done = matched[side].includes(id);
    const sel = side === "l" ? left === id : right === id;
    const wrong = bad && (side === "l" ? bad.l === id : bad.r === id);
    return (
      <button
        key={`${side}-${id}`}
        type="button"
        disabled={done || Boolean(bad)}
        onClick={() => {
          sfx("tap");
          if (side === "l") setLeft(left === id ? null : id);
          else setRight(right === id ? null : id);
        }}
        className={`min-h-[56px] rounded-2xl border px-3 py-2 text-[14px] leading-snug transition ${
          done
            ? "invisible"
            : wrong
            ? "vocab-shake border-2 border-[#E5484D] bg-[#FDECEC]"
            : sel
            ? "border-2 border-[#226CE0] bg-[#E8F1FF] font-extrabold"
            : "border-[#DCE8F8] bg-white font-semibold hover:border-[#226CE0]"
        } ${isWord ? "vocab-word text-[18px]" : ""} text-[#10243F]`}
      >
        {text}
      </button>
    );
  };

  return (
    <div>
      <p className="mb-2 text-center text-[13px] font-bold text-[#4B6584]">
        Lượt {r + 1}/{rounds.length} · chạm một từ rồi chạm nghĩa của nó
      </p>
      <div className="grid grid-cols-2 gap-2.5">
        <div className="flex flex-col gap-2.5">{lefts.map((i) => tile(i.id, i.term, "l", true))}</div>
        <div className="flex flex-col gap-2.5">{rights.map((i) => tile(i.id, i.meaning, "r", false))}</div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Đảo chữ                                                            */
/* ------------------------------------------------------------------ */

function AnagramGame({ items, onAnswer, onFinish }: { items: VocabItem[]; onAnswer: (id: string, ok: boolean) => void; onFinish: () => void }) {
  const deck = useMemo(
    () =>
      pick(
        items.filter((i) => {
          const l = i.term.replace(/[^a-zA-Z]/g, "").length;
          return l >= 2 && l <= 20;
        }),
        12
      ),
    [items]
  );
  const [idx, setIdx] = useState(0);
  const item = deck[idx];
  const letters = useMemo(() => (item ? item.term.toLowerCase().replace(/[^a-z]/g, "").split("") : []), [item]);
  const tiles = useMemo(() => {
    if (letters.length < 2) return letters.map((ch, i) => ({ ch, i }));
    let t = shuffle(letters.map((ch, i) => ({ ch, i })));
    for (let k = 0; k < 5 && t.map((x) => x.ch).join("") === letters.join(""); k++) t = shuffle(t);
    return t;
  }, [letters]);
  const [picked, setPicked] = useState<number[]>([]);
  const [state, setState] = useState<"idle" | "ok" | "bad">("idle");

  const advance = useCallback(() => {
    setPicked([]);
    setState("idle");
    if (idx + 1 >= deck.length) onFinish();
    else setIdx(idx + 1);
  }, [idx, deck.length, onFinish]);

  useEffect(() => {
    if (!item || state !== "idle" || picked.length !== letters.length || letters.length === 0) return;
    const word = picked.map((p) => tiles[p].ch).join("");
    const ok = word === letters.join("");
    setState(ok ? "ok" : "bad");
    onAnswer(item.id, ok);
    const t = window.setTimeout(advance, ok ? 700 : 1600);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked]);

  if (!item) return null;

  // Show the answer slots with the word's own spaces/hyphens kept in place
  let li = 0;
  const slots = item.term.split("").map((ch, k) => {
    if (!/[a-zA-Z]/.test(ch)) return <span key={k} className="w-3" aria-hidden="true">{ch.trim() ? ch : ""}</span>;
    const p = picked[li];
    const shown = state === "bad" ? letters[li] : p !== undefined ? tiles[p].ch : "";
    const filledIdx = li;
    li += 1;
    return (
      <button
        key={k}
        type="button"
        disabled={p === undefined || state !== "idle"}
        onClick={() => setPicked(picked.filter((_, i) => i !== filledIdx))}
        aria-label={shown ? `Bỏ chữ ${shown}` : "Ô trống"}
        className={`flex h-11 w-9 items-center justify-center rounded-xl border-2 text-[20px] font-extrabold uppercase ${
          state === "ok" ? "border-[#2EB872] bg-[#E5F8EE]" : state === "bad" ? "border-[#E5484D] bg-[#FDECEC]" : shown ? "border-[#226CE0] bg-[#E8F1FF]" : "border-dashed border-[#9DBBE6] bg-white"
        } text-[#10243F]`}
      >
        {shown}
      </button>
    );
  });

  return (
    <div>
      <p className="mb-2 text-center text-[13px] font-bold text-[#4B6584]">
        Từ {idx + 1}/{deck.length}
      </p>
      <div key={idx} className={`rounded-[24px] border border-[#DCE8F8] bg-white px-4 py-6 text-center ${state === "bad" ? "vocab-shake" : ""}`}>
        <p className="text-[12px] font-extrabold tracking-wider text-[#4B6584]">XẾP LẠI CHỮ CÁI THÀNH TỪ CÓ NGHĨA</p>
        <p className="mt-2 text-[20px] font-bold text-[#10243F]">{item.meaning}</p>
        {item.pos && <p className="text-[13px] text-[#4B6584]">({item.pos})</p>}
        <div className="mt-4 flex flex-wrap justify-center gap-1.5">{slots}</div>
      </div>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        {tiles.map((t, k) =>
          picked.includes(k) ? (
            <span key={k} className="h-12 w-11 rounded-xl bg-[#EEF3FA]" aria-hidden="true" />
          ) : (
            <button
              key={k}
              type="button"
              disabled={state !== "idle"}
              onClick={() => {
                sfx("tap");
                setPicked([...picked, k]);
              }}
              className="h-12 w-11 rounded-xl border border-[#DCE8F8] bg-white text-[20px] font-extrabold uppercase text-[#10243F] shadow-[0_3px_0_#DCE8F8] hover:border-[#226CE0]"
            >
              {t.ch}
            </button>
          )
        )}
      </div>
      <div className="mt-3 flex justify-center gap-2">
        <button type="button" disabled={picked.length === 0 || state !== "idle"} onClick={() => setPicked(picked.slice(0, -1))} className="btn-ghost-sm min-h-[44px]">
          Xóa chữ cuối
        </button>
        <button
          type="button"
          disabled={state !== "idle"}
          onClick={() => {
            setState("bad");
            onAnswer(item.id, false);
            window.setTimeout(advance, 1600);
          }}
          className="btn-ghost-sm min-h-[44px]"
        >
          Bỏ qua
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Results                                                             */
/* ------------------------------------------------------------------ */

function Results({
  game,
  preview,
  correct,
  total,
  maxCombo,
  seconds,
  wrong,
  result,
  saving,
  saveError,
  onSaveAgain,
  onAgain,
  setHref,
  backHref,
}: {
  game: VocabGameId;
  preview: boolean;
  correct: number;
  total: number;
  maxCombo: number;
  seconds: number;
  wrong: VocabItem[];
  result: PlayResult | null;
  saving: boolean;
  saveError: string;
  onSaveAgain: () => void;
  onAgain: () => void;
  setHref: string;
  backHref: string;
}) {
  const pct = total ? Math.round((correct / total) * 100) : 0;
  const cheer =
    game === "flash"
      ? correct === total
        ? "Thuộc hết cả bộ rồi!"
        : "Lật thêm vài lượt là thuộc hết thôi."
      : pct === 100
      ? "Hoàn hảo! Không trượt câu nào."
      : pct >= 80
      ? "Rất tốt! Sắp thành cao thủ."
      : pct >= 50
      ? "Ổn đó, ôn lại mấy từ sai nhé."
      : "Khởi động thôi — chơi lại là lên tay ngay.";
  const note =
    result?.note === "repeat"
      ? "Chơi lại cùng trò trong ngày nên xu giảm bớt — thử trò khác để nhận đủ xu nhé."
      : result?.note === "daily_cap"
      ? "Hôm nay em đã nhận đủ xu tối đa. Mai chơi tiếp nhé!"
      : result?.note === "too_fast"
      ? "Lượt này nhanh quá nên không tính xu."
      : "";

  return (
    <div className="flex flex-col gap-3">
      <div className="vocab-pop rounded-[28px] border border-[#DCE8F8] bg-white px-5 py-6 text-center">
        <p className="text-[12px] font-extrabold tracking-wider text-[#1757BD]">{gameName(game).toUpperCase()} · KẾT QUẢ</p>
        <p className="mt-2 text-[44px] font-extrabold leading-none text-[#10243F]">
          {correct}
          <span className="text-[24px] text-[#4B6584]">/{total}</span>
        </p>
        <p className="mt-2 font-bold text-[#10243F]">{cheer}</p>
        <div className="mt-4 grid grid-cols-3 gap-2">
          <MiniStat label="Xu nhận" value={preview ? "—" : saving ? "…" : result ? `+${formatXu(result.xp)}` : "—"} gold />
          <MiniStat label="Combo cao nhất" value={`x${maxCombo}`} />
          <MiniStat label="Thời gian" value={`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`} />
        </div>
        {result?.beatAll && <p className="mt-3 rounded-2xl bg-[#FFF4DE] px-3 py-2 text-[14px] font-extrabold text-[#7A4A00]">Em vừa vượt mặt cả đường đua!</p>}
        {note && <p className="mt-3 text-[13px] text-[#4B6584]">{note}</p>}
        {saveError && (
          <div className="mt-3 rounded-2xl bg-[#FDECEC] px-4 py-3" role="alert">
            <p className="text-[14px] font-bold text-[#9B1F45]">{saveError}</p>
            <button type="button" onClick={onSaveAgain} className="btn-tangerine mt-2 inline-flex min-h-[44px] items-center rounded-full px-6 text-[15px] font-extrabold">
              Lưu lại
            </button>
          </div>
        )}
        {result && (
          <p className="mt-3 text-[13px] text-[#4B6584]">
            Tổng {formatXu(result.xpTotal)} xu · chuỗi {result.streak} ngày · đã thuộc {result.mastered} từ
          </p>
        )}
      </div>

      {result?.srs && <SrsPanel srs={result.srs} />}

      {result && result.newBadges.length > 0 && (
        <div className="rounded-[24px] border border-[#F5C66B] bg-[#FFF8EA] px-4 py-4 text-center">
          <p className="text-[15px] font-extrabold text-[#7A4A00]">Huy hiệu mới!</p>
          <div className="mt-3 flex flex-wrap justify-center gap-4">
            {result.newBadges.map((b) => (
              <div key={b.id} className="vocab-pop w-28">
                <BadgeMedal badge={b} earned size={64} showHow />
              </div>
            ))}
          </div>
        </div>
      )}

      {wrong.length > 0 && (
        <div className="rounded-[24px] border border-[#DCE8F8] bg-white px-4 py-4">
          <p className="mb-2 text-[13px] font-extrabold tracking-wider text-[#4B6584]">TỪ CẦN ÔN LẠI</p>
          <ul className="flex flex-col divide-y divide-[#EEF3FA]">
            {wrong.map((w) => (
              <li key={w.id} className="flex items-center gap-3 py-2">
                <SpeakButton text={w.term} />
                <span className="min-w-0 flex-1">
                  <span className="vocab-word block text-[18px] text-[#10243F]">{w.term}</span>
                  <span className="block text-[13px] text-[#4B6584]">{w.meaning}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        <button type="button" onClick={onAgain} className="btn-mint inline-flex items-center justify-center gap-2 rounded-full px-4 text-[15px] font-extrabold">
          <RotateCcw className="h-4 w-4" aria-hidden="true" /> Chơi lại
        </button>
        <Link href={setHref} className="btn-tangerine flex items-center justify-center rounded-full px-4 text-[15px] font-extrabold">
          {game === "review" ? "Về Đua từ vựng" : "Chọn trò khác"}
        </Link>
      </div>
      {game !== "review" && (
        <Link href={backHref} className="mx-auto inline-flex min-h-10 items-center text-[14px] font-bold text-[#1757BD]">
          Về trang Đua từ vựng
        </Link>
      )}
    </div>
  );
}

function SrsPanel({ srs }: { srs: SrsSummary }) {
  const rows: Array<{ tone: string; text: string }> = [];
  if (srs.promoted > 0) {
    rows.push({
      tone: "text-[#11663D] bg-[#E5F8EE]",
      text:
        `${srs.promoted} từ lên hộp mới` +
        (srs.onTime > 0 ? ` · ${srs.onTime} từ ôn đúng hẹn +${srs.onTime * ON_TIME_XP} xu` : ""),
    });
  }
  if (srs.lapsed > 0) rows.push({ tone: "text-[#9B1F45] bg-[#FDECEC]", text: `${srs.lapsed} từ còn sai: về hộp 1, gặp lại ngày mai` });
  if (srs.stillNew > 0) rows.push({ tone: "text-[#9B1F45] bg-[#FDECEC]", text: `${srs.stillNew} từ mới chưa nhớ: hôm nay ôn lại lần nữa nhé` });
  if (srs.slips > 0) rows.push({ tone: "text-[#7A4A00] bg-[#FFF4DE]", text: `${srs.slips} từ trượt lúc đua: vẫn giữ hộp cũ` });
  if (srs.selfRated > 0) {
    rows.push({
      tone: "text-[#7A4A00] bg-[#FFF4DE]",
      text: `${srs.selfRated} từ vẫn đang đến hạn: lật thẻ là để nhớ lại, chơi Ôn tập hoặc trò khác để lên hộp`,
    });
  }
  if (srs.early > 0) {
    rows.push({
      tone: "text-[#4B6584] bg-[#F3F8FF]",
      text: `${srs.early} từ chưa đến hạn ôn: luyện sớm vẫn tốt, nhưng từ chỉ lên hộp khi em ôn đúng ngày hẹn`,
    });
  }
  if (rows.length === 0) return null;
  return (
    <div className="rounded-[24px] border border-[#DCE8F8] bg-white px-4 py-4">
      <p className="mb-2 text-[13px] font-extrabold tracking-wider text-[#4B6584]">LỊCH ÔN CỦA EM</p>
      <ul className="flex flex-col gap-1.5">
        {rows.map((r) => (
          <li key={r.text} className={`rounded-xl px-3 py-2 text-[14px] font-bold ${r.tone}`}>
            {r.text}
          </li>
        ))}
      </ul>
      {srs.nextDue && (
        <p className="mt-2.5 text-[14px] text-[#10243F]">
          Lần ôn tới: <strong>{dueLabel(srs.nextDue)}</strong>
        </p>
      )}
    </div>
  );
}

function MiniStat({ label, value, gold = false }: { label: string; value: string; gold?: boolean }) {
  return (
    <div className={`rounded-2xl px-2 py-2.5 ${gold ? "bg-[#FFF4DE]" : "bg-[#F3F8FF]"}`}>
      <div className={`text-[18px] font-extrabold ${gold ? "text-[#9A5B00]" : "text-[#10243F]"}`}>{value}</div>
      <div className="text-[12px] text-[#4B6584]">{label}</div>
    </div>
  );
}
