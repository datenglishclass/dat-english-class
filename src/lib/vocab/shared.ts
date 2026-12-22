/**
 * Đua từ vựng — pieces used by both the server and the browser:
 * the games, the badges, the paste parser and Vietnam-time day helpers.
 */

export type VocabGameId =
  | "flash"
  | "mcq"
  | "match"
  | "listen"
  | "anagram"
  | "gap"
  | "race"
  | "review";

export interface VocabGameDef {
  id: VocabGameId;
  name: string;
  sub: string;
  tint: string;
}

/** The seven games a set can be played with ("review" is the cross-set review session). */
export const VOCAB_GAMES: VocabGameDef[] = [
  { id: "flash", name: "Lật thẻ", sub: "Học từ mới", tint: "#D6E6FF" },
  { id: "mcq", name: "Chọn nghĩa", sub: "Nhanh tay", tint: "#FFE2A8" },
  { id: "match", name: "Ghép cặp", sub: "Từ ↔ nghĩa", tint: "#C9F0DB" },
  { id: "listen", name: "Nghe & gõ", sub: "Chính tả", tint: "#FFD3DE" },
  { id: "anagram", name: "Đảo chữ", sub: "Xếp lại từ", tint: "#E2D9FF" },
  { id: "gap", name: "Điền vào câu", sub: "Dùng từ đúng chỗ", tint: "#FFE9D6" },
  { id: "race", name: "Đua 60 giây", sub: "Đấu cả lớp", tint: "#BFE3FF" },
];

export const GAME_IDS = new Set<string>([...VOCAB_GAMES.map((g) => g.id), "review"]);

export function gameName(id: string): string {
  if (id === "review") return "Ôn từ cần ôn";
  return VOCAB_GAMES.find((g) => g.id === id)?.name ?? id;
}

export type BadgeTone = "gold" | "sky" | "mint" | "rose" | "violet" | "slate";

export interface VocabBadgeDef {
  id: string;
  name: string;
  how: string;
  code: string;
  tone: BadgeTone;
}

export const VOCAB_BADGES: VocabBadgeDef[] = [
  { id: "first_flight", name: "Cất cánh", how: "Chơi trò đầu tiên", code: "1", tone: "sky" },
  { id: "combo10", name: "Combo 10", how: "Đúng liền 10 câu", code: "x10", tone: "gold" },
  { id: "combo25", name: "Combo 25", how: "Đúng liền 25 câu", code: "x25", tone: "gold" },
  { id: "perfect", name: "Không trượt", how: "Đúng hết một lượt từ 10 câu trở lên", code: "100%", tone: "mint" },
  { id: "streak3", name: "Chuỗi 3 ngày", how: "Học từ 3 ngày liền", code: "3", tone: "rose" },
  { id: "streak7", name: "Chuỗi 7 ngày", how: "Học từ 7 ngày liền", code: "7", tone: "rose" },
  { id: "streak14", name: "Chuỗi 14 ngày", how: "Học từ 14 ngày liền", code: "14", tone: "rose" },
  { id: "streak30", name: "Chuỗi 30 ngày", how: "Học từ 30 ngày liền", code: "30", tone: "rose" },
  { id: "master25", name: "Thuộc 25 từ", how: "Thuộc chắc 25 từ", code: "25", tone: "mint" },
  { id: "master100", name: "Thuộc 100 từ", how: "Thuộc chắc 100 từ", code: "100", tone: "mint" },
  { id: "master300", name: "Thuộc 300 từ", how: "Thuộc chắc 300 từ", code: "300", tone: "mint" },
  { id: "night_owl", name: "Cú đêm", how: "Học từ sau 21 giờ", code: "21h", tone: "violet" },
  { id: "early_bird", name: "Chim sớm", how: "Học từ trước 7 giờ sáng", code: "6h", tone: "sky" },
  { id: "all_games", name: "Đủ 7 trò", how: "Chơi đủ cả 7 trò", code: "7/7", tone: "violet" },
  { id: "race_win", name: "Vượt mặt", how: "Đua 60 giây thắng mọi bạn trên đường đua", code: "1st", tone: "gold" },
  { id: "speed", name: "Thần tốc", how: "Đúng 25 câu trong Đua 60 giây", code: "25s", tone: "sky" },
  { id: "creator", name: "Nhà soạn từ", how: "Tự tạo một bộ từ 10 từ trở lên", code: "+10", tone: "violet" },
  { id: "sharer", name: "Rộng lượng", how: "Chia sẻ bộ từ của em cho lớp", code: "♥", tone: "rose" },
  { id: "xp1000", name: "1 000 xu", how: "Tích đủ 1 000 xu", code: "1K", tone: "gold" },
  { id: "xp5000", name: "5 000 xu", how: "Tích đủ 5 000 xu", code: "5K", tone: "gold" },
  { id: "week_top1", name: "Vô địch tuần", how: "Đứng đầu lớp một tuần", code: "#1", tone: "gold" },
  { id: "week_top3", name: "Top 3 tuần", how: "Vào top 3 của lớp một tuần", code: "Top3", tone: "sky" },
  { id: "marathon", name: "Chăm chỉ", how: "Chơi 10 lượt trong một ngày", code: "10+", tone: "slate" },
  { id: "reviewer", name: "Ôn bài giỏi", how: "Ôn xong 10 từ cần ôn một lượt", code: "↺", tone: "mint" },
];

export const BADGE_TONES: Record<BadgeTone, { bg: string; ink: string }> = {
  gold: { bg: "#FFE2A8", ink: "#7A4A00" },
  sky: { bg: "#D6E6FF", ink: "#1757BD" },
  mint: { bg: "#C9F0DB", ink: "#11663D" },
  rose: { bg: "#FFD3DE", ink: "#9B1F45" },
  violet: { bg: "#E2D9FF", ink: "#4B2FA8" },
  slate: { bg: "#E3EAF4", ink: "#334A66" },
};

/* ------------------------------------------------------------------ */
/* Days in Vietnam time (UTC+7): streaks and weeks follow the class.  */
/* ------------------------------------------------------------------ */

const VN_OFFSET_MS = 7 * 3600 * 1000;

export function vnDay(at: Date | number = Date.now()): string {
  const t = typeof at === "number" ? at : at.getTime();
  return new Date(t + VN_OFFSET_MS).toISOString().slice(0, 10);
}

export function vnHour(at: Date | number = Date.now()): number {
  const t = typeof at === "number" ? at : at.getTime();
  return new Date(t + VN_OFFSET_MS).getUTCHours();
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/* ------------------------------------------------------------------ */
/* Spaced repetition (Leitner)                                         */
/* ------------------------------------------------------------------ */

/**
 * Days until the next review once a word reaches each box. A word only moves
 * up a box when it is answered correctly on or after its due day, so the gaps
 * grow 1 → 3 → 7 → 14 → 30 days. Any wrong answer sends it back to box 1.
 */
export const LEITNER_DAYS = [0, 1, 3, 7, 14, 30];
export const MAX_BOX = 5;
/** "Đã thuộc": still remembered after a gap of at least 3 days. */
export const MASTERED_BOX = 3;
/** Extra xu for each word answered correctly on its review day. */
export const ON_TIME_XP = 5;

/** Midnight (Vietnam time) `days` days after the day of `at`, as an ISO string. */
export function vnDayStartIso(days: number, at: Date | number = Date.now()): string {
  return new Date(`${addDays(vnDay(at), days)}T00:00:00+07:00`).toISOString();
}

/** Whole Vietnam days from today until `dueIso` (0 or less = due now). */
export function daysUntil(dueIso: string, at: Date | number = Date.now()): number {
  const a = Date.parse(`${vnDay(at)}T00:00:00Z`);
  const b = Date.parse(`${vnDay(Date.parse(dueIso))}T00:00:00Z`);
  return Math.round((b - a) / 86400_000);
}

/** "hôm nay", "ngày mai", "3 ngày nữa", "thứ Hai 28/12"… */
export function dueLabel(dueIso: string, at: Date | number = Date.now()): string {
  const d = daysUntil(dueIso, at);
  if (d <= 0) return "hôm nay";
  if (d === 1) return "ngày mai";
  if (d < 7) return `${d} ngày nữa`;
  const day = vnDay(Date.parse(dueIso));
  return `${day.slice(8, 10)}/${day.slice(5, 7)}`;
}

/** What a play did to the schedule, shown on the results screen. */
export interface SrsSummary {
  /** words that moved up a box (answered right on their due day) */
  promoted: number;
  /** of those, words that were real spaced reviews (box 1+), worth bonus xu */
  onTime: number;
  /** words answered wrong: back to box 1, review tomorrow */
  lapsed: number;
  /** brand-new words answered only wrong: still new, still due today */
  stillNew: number;
  /** known words missed in the 60-second race: box unchanged */
  slips: number;
  /** due words only rated "Đã thuộc" on a flash card: still due */
  selfRated: number;
  /** words answered right before their due day: box unchanged */
  early: number;
  /** earliest next review among the words of this play */
  nextDue: string | null;
}

export const EMPTY_SRS: SrsSummary = {
  promoted: 0,
  onTime: 0,
  lapsed: 0,
  stillNew: 0,
  slips: 0,
  selfRated: 0,
  early: 0,
  nextDue: null,
};

/** The separate senses of a meaning: "khổng lồ, to lớn" → ["khổng lồ", "to lớn"]. */
function senses(meaning: string): string[] {
  return meaning
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .split(/[,;/]/)
    .map((s) => s.replace(/[.!?]/g, "").replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/** Same word, or a shared sense: one could be a right answer to the other's question. */
export function overlaps(a: { term: string; meaning: string }, b: { term: string; meaning: string }): boolean {
  if (a.term.trim().toLowerCase() === b.term.trim().toLowerCase()) return true;
  const of = new Set(senses(a.meaning));
  return senses(b.meaning).some((s) => of.has(s));
}

/** Monday of the week that holds `day` (YYYY-MM-DD). */
export function weekStart(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7; // Monday = 0
  return addDays(day, -dow);
}

export function monthStart(day: string): string {
  return `${day.slice(0, 7)}-01`;
}

/** Current run of consecutive days ending today or yesterday. */
export function currentStreak(days: string[], today = vnDay()): number {
  const set = new Set(days);
  let cursor = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(cursor)) {
    n += 1;
    cursor = addDays(cursor, -1);
  }
  return n;
}

/* ------------------------------------------------------------------ */
/* Paste parser: Excel columns, "word - nghĩa", "word (n) /ipa/: ..." */
/* ------------------------------------------------------------------ */

export interface VocabDraftItem {
  term: string;
  meaning: string;
  ipa: string;
  pos: string;
  example: string;
}

export const LIMITS = {
  items: 200,
  term: 80,
  meaning: 200,
  ipa: 60,
  pos: 20,
  example: 300,
  title: 120,
  note: 300,
};

const POS_RE =
  /^\(?\s*(n|v|adj|adv|prep|pron|conj|phr|phrase|idiom|det|int|exclam|noun|verb|adjective|adverb|n\.?\s*phr|v\.?\s*phr|phr\.?\s*v|c|u|n\s*\[[cu]\]|[nv]\/[nv])\s*\.?\s*\)?$/i;
const IPA_RE = /^[/[].*[/\]]$/;

function clean(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

function looksEnglishSentence(s: string): boolean {
  const words = s.split(/\s+/).filter(Boolean);
  if (words.length < 4) return false;
  const vietnamese = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;
  return !vietnamese.test(s);
}

/** Split one line into term / meaning / ipa / pos / example, guessing each column by its look. */
export function parseVocabLine(raw: string): VocabDraftItem | null {
  const line = raw.replace(/^\s*(\d+[.)]|[-*•])\s+/, "").trim();
  if (!line) return null;

  let parts: string[];
  if (line.includes("\t")) parts = line.split("\t");
  else if (line.includes("|")) parts = line.split("|");
  else {
    const m = line.match(/^(.+?)\s+[-–—=:]\s+(.+)$/) || line.match(/^(.+?)\s*[:=]\s*(.+)$/);
    parts = m ? [m[1], ...m[2].split(/\s+[-–—]\s+/)] : [line];
  }
  parts = parts.map(clean).filter(Boolean);
  if (parts.length === 0) return null;

  const item: VocabDraftItem = { term: "", meaning: "", ipa: "", pos: "", example: "" };
  let term = parts.shift()!;

  // "pollution (n) /pəˈluːʃn/" written in the first column
  const ipaIn = term.match(/\s*([/[][^/\]]+[/\]])\s*/);
  if (ipaIn) {
    item.ipa = ipaIn[1];
    term = clean(term.replace(ipaIn[0], " "));
  }
  const posIn = term.match(/\s*\(([a-z.\s/[\]]{1,12})\)\s*$/i);
  if (posIn && POS_RE.test(posIn[1])) {
    item.pos = clean(posIn[1]);
    term = clean(term.slice(0, posIn.index));
  }
  item.term = term;

  const rest: string[] = [];
  for (const p of parts) {
    if (!item.ipa && IPA_RE.test(p)) item.ipa = p;
    else if (!item.pos && POS_RE.test(p)) item.pos = p.replace(/[()]/g, "").trim();
    else rest.push(p);
  }
  // Meaning is the first non-English-sentence column; an English sentence is the example.
  for (const p of rest) {
    if (!item.example && looksEnglishSentence(p) && item.meaning) item.example = p;
    else if (!item.meaning) item.meaning = p;
    else if (!item.example) item.example = p;
    else item.meaning = `${item.meaning}; ${p}`;
  }
  if (!item.term) return null;
  return item;
}

export function parseVocabText(text: string): VocabDraftItem[] {
  const out: VocabDraftItem[] = [];
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const item = parseVocabLine(line);
    if (!item) continue;
    // Skip an Excel header row
    if (out.length === 0 && /^(word|từ|term|vocabulary|từ vựng)$/i.test(item.term) && /^(meaning|nghĩa|definition)/i.test(item.meaning)) continue;
    out.push(item);
  }
  return out;
}

/** Trim and cut every field; drop rows without a term or a meaning. */
export function normalizeItems(items: unknown): VocabDraftItem[] {
  if (!Array.isArray(items)) return [];
  const out: VocabDraftItem[] = [];
  for (const raw of items.slice(0, LIMITS.items)) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    const s = (k: string, max: number) => clean(String(r[k] ?? "")).slice(0, max);
    const item = {
      term: s("term", LIMITS.term),
      meaning: s("meaning", LIMITS.meaning),
      ipa: s("ipa", LIMITS.ipa),
      pos: s("pos", LIMITS.pos),
      example: s("example", LIMITS.example),
    };
    if (item.term && item.meaning) out.push(item);
  }
  return out;
}

/** The example sentence with the term blanked out, or null if the term is not in it. */
export function gapSentence(term: string, example: string): string | null {
  if (!example) return null;
  const esc = term.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (!esc) return null;
  // Allow simple word endings: pollute → polluted, policy → policies
  const stem = esc.length > 4 ? esc.replace(/(e|y)$/i, "") : esc;
  const re = new RegExp(`\\b${stem}[a-z]{0,4}\\b`, "i");
  if (!re.test(example)) return null;
  return example.replace(re, "_____");
}

/* ------------------------------------------------------------------ */
/* XP rules (the server recomputes them; the browser only shows them) */
/* ------------------------------------------------------------------ */

export function baseXp(game: string, correct: number, total: number, maxCombo: number): number {
  if (game === "flash") return Math.min(correct * 4, 120);
  let xp = correct * 10 + Math.floor(maxCombo / 5) * 5;
  if (total >= 8 && correct === total) xp += 20;
  return Math.min(xp, 300);
}
