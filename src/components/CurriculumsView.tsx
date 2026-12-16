"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Plus,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { SkillBadge } from "./StatusBadge";
import { askConfirm } from "./ConfirmDialog";

interface CurriculumSummary {
  id: string;
  name: string;
  description: string;
  is_demo: number;
  source_type: string;
  lesson_count: number;
  class_count: number;
  /** 'ws' = Writing/Speaking (main), 'rl' = Reading/Listening (runs alongside) */
  track?: string;
  lessons_per_week?: number;
}

type LessonSkillValue = "speaking" | "writing" | "mixed" | "reading" | "listening";

interface DraftLesson {
  id?: string;
  title: string;
  skill: LessonSkillValue;
  objectives: string;
  homeworkSuggestion: string;
  materialsUrl: string;
  materialsLabel: string;
  needsReview?: boolean;
  reviewReason?: string;
}

function detectSkill(text: string): LessonSkillValue {
  const lower = text.toLowerCase();
  const hasRd = lower.includes("reading");
  const hasLi = lower.includes("listening");
  if (hasRd && !hasLi) return "reading";
  if (hasLi && !hasRd) return "listening";
  const hasSp = lower.includes("speaking") || lower.includes("part 1") || lower.includes("part 2") || lower.includes("part 3");
  const hasWr = lower.includes("writing") || lower.includes("task 1") || lower.includes("task 2");
  if (hasSp && !hasWr) return "speaking";
  if (hasWr && !hasSp) return "writing";
  return "mixed";
}

function parseCsvOrTable(raw: string): DraftLesson[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const delimiter = lines[0].includes("\t") ? "\t" : ",";
  const rows = lines.map((line) => {
    const cols: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === delimiter && !inQuotes) {
        cols.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    cols.push(current.trim());
    return cols;
  });

  // Skip header if first row looks like column headers
  const firstLower = rows[0].join(" ").toLowerCase();
  const startIdx =
    firstLower.includes("buổi") ||
    firstLower.includes("tên") ||
    firstLower.includes("title") ||
    firstLower.includes("lesson")
      ? 1
      : 0;

  return rows.slice(startIdx).map((cols, idx) => {
    const title = cols[0] || `Buổi ${idx + 1}`;
    const skillRaw = cols[1] || "";
    const skill =
      skillRaw.toLowerCase().includes("speak")
        ? "speaking"
        : skillRaw.toLowerCase().includes("writ")
        ? "writing"
        : skillRaw.toLowerCase().includes("read")
        ? "reading"
        : skillRaw.toLowerCase().includes("listen")
        ? "listening"
        : detectSkill(`${title} ${skillRaw}`);
    const objectives = cols[2] || "";
    const homeworkSuggestion = cols[3] || "";
    const materialsUrl = cols[4] || "";
    const materialsLabel = cols[5] || (materialsUrl ? "Tài liệu buổi học" : "");
    const needsReview = !objectives;
    return {
      title,
      skill,
      objectives,
      homeworkSuggestion,
      materialsUrl,
      materialsLabel,
      needsReview,
      reviewReason: needsReview ? "Thiếu mục tiêu buổi học — kiểm tra lại" : undefined,
    };
  });
}

function parseUnstructuredDocument(raw: string): DraftLesson[] {
  const blocks = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return blocks.map((line, idx) => {
    const parts = line.split(/\s[-–—|:]\s/);
    const title = parts[0]?.trim() || `Buổi ${idx + 1}`;
    const objectives = parts[1]?.trim() || "";
    const homeworkSuggestion = parts[2]?.trim() || "";
    const skill = detectSkill(line);
    const missing: string[] = [];
    if (!objectives) missing.push("chưa rõ mục tiêu");
    if (skill === "mixed") missing.push("chưa rõ kỹ năng");
    return {
      title,
      skill,
      objectives,
      homeworkSuggestion,
      materialsUrl: "",
      materialsLabel: "",
      needsReview: missing.length > 0,
      reviewReason: missing.length > 0 ? `Cần duyệt: ${missing.join(", ")}` : undefined,
    };
  });
}

export function CurriculumsView() {
  const [curriculums, setCurriculums] = useState<CurriculumSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<{
    curriculum: CurriculumSummary;
    lessons: DraftLesson[];
    linkedClasses: Array<{ id: string; name: string }>;
  } | null>(null);

  const [mode, setMode] = useState<"browse" | "import">("browse");
  const [importTab, setImportTab] = useState<"table" | "document">("table");
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newTrack, setNewTrack] = useState<"ws" | "rl">("ws");
  const [newPerWeek, setNewPerWeek] = useState(2);
  const [rawInput, setRawInput] = useState(
    `Tên buổi,Kỹ năng,Mục tiêu,Bài tập,Link tài liệu\nBuổi 1: Speaking Part 1 Fluency,Speaking,Mở rộng câu trả lời 2-3 câu,Thu âm 4 câu chủ đề Work/Study,https://docs.google.com/document/d/sample-1\nBuổi 2: Writing Task 2 Opinion,Writing,Viết mở bài rõ lập trường và Body 1 chặt chẽ,Viết bài Task 2 về AI in Education,https://docs.google.com/document/d/sample-2`
  );
  const [previewLessons, setPreviewLessons] = useState<DraftLesson[]>([]);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  async function loadList() {
    const res = await fetch("/api/curriculums", { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      const list = json.curriculums || [];
      setCurriculums(list);
      if (list.length > 0 && !selectedId) {
        setSelectedId(list[0].id);
      }
    }
  }

  async function loadDetail(id: string) {
    const res = await fetch(`/api/curriculums/${id}`, { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setSelectedDetail({
        curriculum: json.curriculum,
        linkedClasses: json.linkedClasses || [],
        lessons: (json.lessons || []).map((l: Record<string, string>) => ({
          id: l.id,
          title: l.title,
          skill: (l.skill as LessonSkillValue) || "mixed",
          objectives: l.objectives || "",
          homeworkSuggestion: l.homework_suggestion || "",
          materialsUrl: l.materials_url || "",
          materialsLabel: l.materials_label || "",
        })),
      });
    }
  }

  useEffect(() => {
    loadList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (selectedId && mode === "browse") {
      loadDetail(selectedId);
    }
  }, [selectedId, mode]);

  function handlePreviewParse() {
    const parsed =
      importTab === "table"
        ? parseCsvOrTable(rawInput)
        : parseUnstructuredDocument(rawInput);
    setPreviewLessons(parsed);
  }

  async function handleCsvFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawInput(text);
    setImportTab("table");
    setPreviewLessons(parseCsvOrTable(text));
    if (!newName) {
      setNewName(file.name.replace(/\.(csv|txt)$/i, ""));
    }
  }

  async function handleConfirmImport() {
    if (!newName.trim() || previewLessons.length === 0) return;
    setSaving(true);
    setStatusMsg("");
    const res = await fetch("/api/curriculums", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newName.trim(),
        description: newDesc.trim(),
        sourceType: importTab === "table" ? "csv" : "document",
        lessons: previewLessons,
        track: newTrack,
        lessonsPerWeek: newTrack === "rl" ? newPerWeek : 2,
      }),
    });
    setSaving(false);
    if (res.ok) {
      const json = await res.json();
      setMode("browse");
      setNewName("");
      setNewDesc("");
      setPreviewLessons([]);
      await loadList();
      setSelectedId(json.id);
      setStatusMsg("Đã lưu giáo trình mới!");
    }
  }

  async function handleSaveTemplateEdits() {
    if (!selectedDetail) return;
    setSaving(true);
    setStatusMsg("");
    const res = await fetch(`/api/curriculums/${selectedDetail.curriculum.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: selectedDetail.curriculum.name,
        description: selectedDetail.curriculum.description,
        lessons: selectedDetail.lessons,
        ...(selectedDetail.curriculum.track === "rl"
          ? { lessonsPerWeek: selectedDetail.curriculum.lessons_per_week || 2 }
          : {}),
      }),
    });
    setSaving(false);
    if (res.ok) {
      setStatusMsg(
        "Đã cập nhật giáo trình mẫu! Lịch sử các buổi đã dạy ở từng lớp vẫn được giữ nguyên."
      );
      await loadList();
      await loadDetail(selectedDetail.curriculum.id);
    }
  }

  async function handleDeleteCurriculum() {
    if (!selectedDetail) return;
    const { id, name } = selectedDetail.curriculum;
    setStatusMsg("");
    setDeleteError("");
    const ok = await askConfirm({
      tone: "danger",
      title: `Xóa giáo trình "${name}"?`,
      message: `${selectedDetail.lessons.length} buổi học trong giáo trình sẽ bị xóa. Không khôi phục được.`,
      confirmLabel: "Xóa giáo trình",
    });
    if (!ok) return;
    setDeleting(true);
    const res = await fetch(`/api/curriculums/${id}`, { method: "DELETE" }).catch(() => null);
    setDeleting(false);
    if (!res?.ok) {
      const json = await res?.json().catch(() => null);
      setDeleteError(json?.error || "Chưa xóa được. Kiểm tra mạng rồi thử lại.");
      return;
    }
    const rest = curriculums.filter((c) => c.id !== id);
    setCurriculums(rest);
    setSelectedDetail(null);
    setSelectedId(rest[0]?.id ?? null);
    setStatusMsg(`Đã xóa giáo trình "${name}".`);
    window.scrollTo({ top: 0 });
  }

  return (
    <div className="space-y-6">
      <div className="hero-aqua-gradient rounded-3xl p-6 text-white shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-white/90">
            Kho giáo trình dùng chung
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-1">
            Giáo trình &amp; nhập nhanh lộ trình
          </h1>
          <p className="text-sm text-white/90 font-medium mt-1">
            Dùng chung một giáo trình cho nhiều lớp. Sửa mẫu không làm mất lịch sử các buổi đã ghi nhận.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setMode(mode === "import" ? "browse" : "import");
            setStatusMsg("");
          }}
          className="btn-tangerine inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-extrabold cursor-pointer self-start sm:self-auto"
        >
          {mode === "import" ? (
            <>
              <BookOpen className="h-4 w-4" /> Quay lại danh sách
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" /> Nhập giáo trình mới
            </>
          )}
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-bold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {statusMsg}
        </div>
      )}

      {mode === "import" ? (
        <div className="card-soft p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold text-[#163242]">
              Nhập nhanh từ bảng / CSV hoặc tài liệu
            </h2>
            <div className="flex rounded-full bg-[#eef9f9] p-1 border border-[#d4ecec]">
              <button
                type="button"
                onClick={() => setImportTab("table")}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                  importTab === "table"
                    ? "bg-white text-[#163242] shadow-sm"
                    : "text-[#527182]"
                }`}
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-[#2ec4b6]" />
                Dán bảng / Tải CSV
              </button>
              <button
                type="button"
                onClick={() => setImportTab("document")}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                  importTab === "document"
                    ? "bg-white text-[#163242] shadow-sm"
                    : "text-[#527182]"
                }`}
              >
                <FileText className="h-3.5 w-3.5 text-[#ff9f38]" />
                Từ tài liệu văn bản
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-4">
            <div>
              <span className="block text-xs font-bold text-[#355464] mb-1">Loại giáo trình</span>
              <div role="radiogroup" aria-label="Loại giáo trình" className="inline-flex rounded-full border border-[#d4ecec] bg-white p-1">
                {([
                  ["ws", "Writing / Speaking"],
                  ["rl", "Reading / Listening"],
                ] as const).map(([k, text]) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={newTrack === k}
                    onClick={() => setNewTrack(k)}
                    className={`min-h-9 rounded-full px-4 text-sm font-extrabold transition cursor-pointer ${
                      newTrack === k ? "bg-[#163242] text-white" : "text-[#4c6b7c] hover:text-[#163242]"
                    }`}
                  >
                    {text}
                  </button>
                ))}
              </div>
            </div>
            {newTrack === "rl" && (
              <div>
                <label htmlFor="new-per-week" className="block text-xs font-bold text-[#355464] mb-1">
                  Số buổi mỗi tuần
                </label>
                <select
                  id="new-per-week"
                  value={newPerWeek}
                  onChange={(e) => setNewPerWeek(Number(e.target.value))}
                  className="pill-input px-3 py-2 text-sm bg-white"
                >
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n} value={n}>
                      {n} buổi
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          {newTrack === "rl" && (
            <p className="text-xs text-[#527182]">
              Giáo trình Reading/Listening được gắn thêm vào lớp, chạy song song với giáo trình Writing/Speaking (trang
              lớp → Tiến độ giáo trình → Reading / Listening).
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#355464] mb-1">
                Tên giáo trình *
              </label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="VD: IELTS Intensive 6.5 — Khóa mùa thu"
                className="pill-input w-full px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#355464] mb-1">
                Mô tả ngắn
              </label>
              <input
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="VD: 12 buổi luyện chuyên sâu Speaking & Writing"
                className="pill-input w-full px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-[#355464]">
                {importTab === "table"
                  ? "Dán bảng từ Excel/Google Sheets (Tab) hoặc CSV (Tên buổi, Kỹ năng, Mục tiêu, Bài tập, Link tài liệu)"
                  : "Dán nội dung tài liệu (mỗi dòng 1 buổi: Tên buổi - Mục tiêu - Bài tập). Các mục chưa rõ sẽ được đánh dấu để duyệt."}
              </label>
              <label className="inline-flex items-center gap-1.5 rounded-full border border-[#cde6e8] bg-[#f4fbfb] px-3 py-1 text-xs font-bold text-[#163242] hover:border-[#2ec4b6] cursor-pointer">
                <Upload className="h-3.5 w-3.5 text-[#2ec4b6]" />
                Tải file CSV
                <input
                  type="file"
                  accept=".csv,.txt"
                  onChange={handleCsvFileUpload}
                  className="hidden"
                />
              </label>
            </div>
            <textarea
              rows={6}
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              className="pill-input w-full p-3.5 font-mono text-xs"
            />
            <button
              type="button"
              onClick={handlePreviewParse}
              className="btn-mint rounded-full px-5 py-2 text-xs font-extrabold cursor-pointer"
            >
              Xem trước dữ liệu trước khi lưu
            </button>
          </div>

          {previewLessons.length > 0 && (
            <div className="space-y-3 pt-3 border-t border-[#d8eeee]">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-[#163242]">
                  Xem trước ({previewLessons.length} buổi) — Chỉnh trực tiếp nếu cần
                </h3>
                <button
                  type="button"
                  disabled={saving || !newName.trim()}
                  onClick={handleConfirmImport}
                  className="btn-tangerine rounded-full px-5 py-2 text-xs font-extrabold cursor-pointer"
                >
                  {saving ? "Đang lưu..." : "Xác nhận & lưu giáo trình"}
                </button>
              </div>

              <div className="space-y-2.5">
                {previewLessons.map((l, idx) => (
                  <div
                    key={idx}
                    className={`rounded-2xl border p-3.5 space-y-2 ${
                      l.needsReview
                        ? "border-amber-300 bg-amber-50/40"
                        : "border-[#d8eeee] bg-[#f9fdfd]"
                    }`}
                  >
                    {l.reviewReason && (
                      <p className="text-[12px] font-bold text-amber-800 flex items-center gap-1">
                        <AlertCircle className="h-3.5 w-3.5" /> {l.reviewReason}
                      </p>
                    )}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
                      <input
                        value={l.title}
                        onChange={(e) => {
                          const next = [...previewLessons];
                          next[idx] = { ...l, title: e.target.value };
                          setPreviewLessons(next);
                        }}
                        className="pill-input md:col-span-4 px-3 py-1.5 text-xs font-bold"
                        placeholder="Tên buổi"
                      />
                      <select
                        value={l.skill}
                        onChange={(e) => {
                          const next = [...previewLessons];
                          next[idx] = {
                            ...l,
                            skill: e.target.value as LessonSkillValue,
                          };
                          setPreviewLessons(next);
                        }}
                        className="pill-input md:col-span-2 px-2.5 py-1.5 text-xs bg-white"
                      >
                        <option value="speaking">Speaking</option>
                        <option value="writing">Writing</option>
                        <option value="mixed">Tổng hợp</option>
                        <option value="reading">Reading</option>
                        <option value="listening">Listening</option>
                      </select>
                      <input
                        value={l.objectives}
                        onChange={(e) => {
                          const next = [...previewLessons];
                          next[idx] = {
                            ...l,
                            objectives: e.target.value,
                            needsReview: !e.target.value,
                          };
                          setPreviewLessons(next);
                        }}
                        className="pill-input md:col-span-3 px-3 py-1.5 text-xs"
                        placeholder="Mục tiêu buổi học"
                      />
                      <input
                        value={l.homeworkSuggestion}
                        onChange={(e) => {
                          const next = [...previewLessons];
                          next[idx] = { ...l, homeworkSuggestion: e.target.value };
                          setPreviewLessons(next);
                        }}
                        className="pill-input md:col-span-3 px-3 py-1.5 text-xs"
                        placeholder="Bài tập gợi ý"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Sidebar list */}
          <div className="lg:col-span-4 space-y-3">
            {curriculums.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setDeleteError("");
                  setSelectedId(c.id);
                }}
                className={`w-full text-left card-soft p-4 transition cursor-pointer ${
                  selectedId === c.id
                    ? "border-2 border-[#2ec4b6] bg-[#f4fbfb]"
                    : "hover:border-[#8dd6d9]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-extrabold text-sm text-[#163242]">
                    {c.name}
                  </h3>
                  {c.track === "rl" && (
                    <span className="shrink-0 rounded-full bg-[#e8f0ff] border border-[#c3d5fb] px-2 py-0.5 text-[12px] font-extrabold text-[#1d4ed8]">
                      Reading/Listening
                    </span>
                  )}
                  {Boolean(c.is_demo) && (
                    <span className="shrink-0 rounded-full bg-[#fff3e4] border border-[#ffd8ad] px-2 py-0.5 text-[12px] font-extrabold text-[#c25e00]">
                      Demo
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-[#527182] line-clamp-2">
                  {c.description}
                </p>
                <div className="mt-2.5 flex items-center gap-3 text-[12px] font-bold text-[#0f766e]">
                  <span>{c.lesson_count} buổi học</span>
                  <span>•</span>
                  <span>{c.class_count} lớp đang dùng</span>
                </div>
              </button>
            ))}
          </div>

          {/* Detail & Editor */}
          <div className="lg:col-span-8">
            {selectedDetail ? (
              <div className="card-soft p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-extrabold text-[#163242]">
                        {selectedDetail.curriculum.name}
                      </h2>
                      {Boolean(selectedDetail.curriculum.is_demo) && (
                        <span className="rounded-full bg-[#fff3e4] border border-[#ffd8ad] px-2.5 py-0.5 text-xs font-extrabold text-[#c25e00]">
                          Giáo trình mẫu (Demo)
                        </span>
                      )}
                    </div>
                    {selectedDetail.curriculum.track === "rl" && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#355464]">
                        <span className="rounded-full bg-[#e8f0ff] border border-[#c3d5fb] px-2.5 py-0.5 font-extrabold text-[#1d4ed8]">
                          Reading/Listening
                        </span>
                        <label htmlFor="cur-per-week" className="font-bold">
                          Số buổi mỗi tuần
                        </label>
                        <select
                          id="cur-per-week"
                          value={selectedDetail.curriculum.lessons_per_week || 2}
                          onChange={(e) =>
                            setSelectedDetail({
                              ...selectedDetail,
                              curriculum: { ...selectedDetail.curriculum, lessons_per_week: Number(e.target.value) },
                            })
                          }
                          className="pill-input px-2 py-1 text-xs bg-white"
                        >
                          {[1, 2, 3, 4].map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <p className="text-xs text-[#527182] mt-1">
                      Đang áp dụng cho:{" "}
                      {selectedDetail.linkedClasses.length > 0
                        ? selectedDetail.linkedClasses.map((c) => c.name).join(", ")
                        : "Chưa gắn lớp nào"}
                    </p>
                    {selectedDetail.linkedClasses.length > 0 && (
                      <p className="mt-1 text-xs text-[#527182]">
                        Đang có lớp dùng nên chưa xóa được giáo trình này.
                      </p>
                    )}
                    {deleteError && (
                      <p role="alert" className="mt-1 text-xs font-bold text-red-700">
                        {deleteError}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {selectedDetail.linkedClasses.length === 0 && (
                      <button
                        type="button"
                        disabled={deleting || saving}
                        onClick={handleDeleteCurriculum}
                        className="inline-flex min-h-11 sm:min-h-9 items-center gap-1.5 rounded-full border border-red-200 bg-white px-3.5 text-xs font-bold text-red-700 transition hover:border-red-400 hover:bg-red-50 disabled:opacity-60 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {deleting ? "Đang xóa…" : "Xóa giáo trình"}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={saving || deleting}
                      onClick={handleSaveTemplateEdits}
                      className="btn-tangerine inline-flex min-h-11 sm:min-h-9 items-center gap-1.5 rounded-full px-4 text-xs font-extrabold cursor-pointer"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {saving ? "Đang lưu..." : "Lưu thay đổi mẫu"}
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl bg-[#f1fafa] border border-[#cdeaea] px-4 py-2.5 text-xs text-[#355464]">
                  Các buổi đã ghi nhận là <strong>Đã dạy</strong> hoặc{" "}
                  <strong>Dạy một phần</strong> ở từng lớp sẽ tự động khóa lịch sử, không bị ghi đè khi bạn chỉnh sửa giáo trình mẫu.
                </div>

                <div className="space-y-3">
                  {selectedDetail.lessons.map((l, idx) => (
                    <div
                      key={l.id || idx}
                      className="rounded-2xl border border-[#d8eeee] bg-white p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#eef9f9] text-xs font-extrabold text-[#163242]">
                            {idx + 1}
                          </span>
                          <SkillBadge skill={l.skill} />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const next = selectedDetail.lessons.filter(
                              (_, i) => i !== idx
                            );
                            setSelectedDetail({ ...selectedDetail, lessons: next });
                          }}
                          className="text-xs text-slate-400 hover:text-red-500 cursor-pointer"
                          title="Xóa buổi khỏi mẫu"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
                        <input
                          value={l.title}
                          onChange={(e) => {
                            const next = [...selectedDetail.lessons];
                            next[idx] = { ...l, title: e.target.value };
                            setSelectedDetail({ ...selectedDetail, lessons: next });
                          }}
                          className="pill-input md:col-span-9 px-3 py-1.5 text-xs font-bold"
                          placeholder="Tên buổi học"
                        />
                        <select
                          value={l.skill}
                          onChange={(e) => {
                            const next = [...selectedDetail.lessons];
                            next[idx] = {
                              ...l,
                              skill: e.target.value as LessonSkillValue,
                            };
                            setSelectedDetail({ ...selectedDetail, lessons: next });
                          }}
                          className="pill-input md:col-span-3 px-2.5 py-1.5 text-xs bg-white"
                        >
                          <option value="speaking">Speaking</option>
                          <option value="writing">Writing</option>
                          <option value="mixed">Tổng hợp</option>
                        <option value="reading">Reading</option>
                        <option value="listening">Listening</option>
                        </select>
                        <input
                          value={l.objectives}
                          onChange={(e) => {
                            const next = [...selectedDetail.lessons];
                            next[idx] = { ...l, objectives: e.target.value };
                            setSelectedDetail({ ...selectedDetail, lessons: next });
                          }}
                          className="pill-input md:col-span-6 px-3 py-1.5 text-xs"
                          placeholder="Mục tiêu buổi học"
                        />
                        <input
                          value={l.homeworkSuggestion}
                          onChange={(e) => {
                            const next = [...selectedDetail.lessons];
                            next[idx] = { ...l, homeworkSuggestion: e.target.value };
                            setSelectedDetail({ ...selectedDetail, lessons: next });
                          }}
                          className="pill-input md:col-span-6 px-3 py-1.5 text-xs"
                          placeholder="Bài tập gợi ý"
                        />
                      </div>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() =>
                      setSelectedDetail({
                        ...selectedDetail,
                        lessons: [
                          ...selectedDetail.lessons,
                          {
                            title: `Buổi ${selectedDetail.lessons.length + 1}: Nội dung mới`,
                            skill: "mixed",
                            objectives: "",
                            homeworkSuggestion: "",
                            materialsUrl: "",
                            materialsLabel: "",
                          },
                        ],
                      })
                    }
                    className="w-full rounded-2xl border-2 border-dashed border-[#bfe3e3] py-3 text-xs font-extrabold text-[#0f766e] hover:bg-[#f2fafa] cursor-pointer"
                  >
                    + Thêm buổi học vào giáo trình mẫu
                  </button>
                </div>
              </div>
            ) : (
              <div className="card-soft p-8 text-center text-sm text-[#527182]">
                {curriculums.length > 0
                  ? "Chọn một giáo trình để xem chi tiết."
                  : 'Chưa có giáo trình nào. Bấm "Nhập giáo trình mới" để thêm.'}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
